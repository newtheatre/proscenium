// Applying and undoing a programme import (C-63, part 3's import table). Each chunk is its own
// unit, so a refusal can still be recorded as failed in the job's; a chunk run twice finds `done`
// moved on and does nothing.
import { sql } from 'drizzle-orm'
import { all, createUnit, first, isRefusal, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { createProduction, deleteProduction, freeProductionSlug, updateProduction } from '../service'
import { createPerformance, deletePerformance } from '../performances'
import { updatePerformance } from '../performances-update'
import { joinCollections } from '../collections'
import { insertCredit } from '../credits'
import { CHANGED, importRow, previewOf, refuseWhileBusy, sourceOf, spacesOpen, SKIP, type ImportRow } from './service'
import type { ImportItem } from './sources'
import type { ImportMapping, UndoBlocker } from '../../../shared/programme-import'

const MOST_PEOPLE = 10 // not-policy: credits made for one session, so one item always fits a unit
const MOST_ITEMS = 50 // not-policy: the specification's largest chunk
const UNDO_CHUNK = 10 // not-policy: productions removed in one unit, three statements each

/**
 * Applies the previewed import once the person has confirmed the counts it shows now. With
 * `confirmNone`, their own explicit answer, what it makes is marked as having no effects or warnings to list.
 */
export async function applyImport(unit: UnitView, id: string, expected: { new: number, updated: number, confirmNone?: boolean }): Promise<void> {
  const row = await importRow(id)
  if (row.state !== 'previewed') refuse('core.import.not-previewed', 'This import has already been applied.', { status: 409 })
  await refuseWhileBusy(id)
  const summary = await previewOf(await sourceOf(row), JSON.parse(row.mapping) as ImportMapping)
  if (summary.refused.length)
    refuse('core.import.rows-refused', `${summary.refused.length === 1 ? 'One row' : `${summary.refused.length} rows`} cannot be imported.`, { status: 422, remedy: 'Fix them in the file and import it again, or map their room to Skip.' })
  if (summary.new !== expected.new || summary.updated !== expected.updated)
    refuse('core.import.counts-changed', `The preview now shows ${summary.new} new and ${summary.updated} updated, not ${expected.new} and ${expected.updated}.`, { status: 409, remedy: 'Check the preview again, then apply.' })
  const confirmNone = expected.confirmNone === true && summary.new > 0
  unit.add(sql`UPDATE core_imports SET state = 'applying', done = 0, failure = NULL, summary = ${JSON.stringify({ ...summary, confirmNone })} WHERE id = ${id} AND state = 'previewed'`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['core.import', id], detail: { to: 'applying', new: summary.new, updated: summary.updated, confirmNone } })
  unit.enqueue('core.apply-import', { importId: id, from: 0 }, { dedupeKey: `${id}:apply:0` })
}

/** The items applying writes, in the file's order: every one not skipped. */
async function placedItems(row: ImportRow): Promise<{ items: ImportItem[], mapping: ImportMapping }> {
  const mapping = JSON.parse(row.mapping) as ImportMapping
  const items = (await sourceOf(row)).items.filter(i => mapping.rooms[i.room] && mapping.rooms[i.room] !== SKIP)
  return { items, mapping }
}

/** How many statements an item may take, so a chunk stays inside core.units.statement-limit. */
const cost = (item: ImportItem) => 12 + 3 * Math.min(item.people.length, MOST_PEOPLE) // not-policy: a new production, its collections and its date

interface ChunkContext {
  row: ImportRow
  mapping: ImportMapping
  actor: Actor
  venues: Map<string, string>
  section: string | null
  made: Map<string, string>
  touched: Set<string>
  slugs: Set<string>
  /** Ruling R3: the person said, when applying, that nothing new here has effects or warnings to list. */
  confirmNone: boolean
}

async function newProduction(unit: UnitView, item: ImportItem, ctx: ChunkContext): Promise<string> {
  const slug = await freeProductionSlug(item.title, ctx.slugs)
  ctx.slugs.add(slug)
  const id = await createProduction(unit, {
    title: item.title, slug, kind: ctx.row.kind === 'pretalx' ? 'event' : 'own', summary: item.summary, description: item.description,
    categoryTermId: item.category ? ctx.mapping.categories[item.category] ?? null : null, seasonId: ctx.row.season_id,
    importId: ctx.row.id, externalRef: item.productionRef, ...(ctx.confirmNone ? { effectsConfirmedNone: true, advisoriesConfirmedNone: true } : {}),
  }, ctx.row.created_by)
  const collections = [ctx.row.collection_id, item.track ? ctx.mapping.tracks[item.track] : null].filter((c): c is string => !!c)
  await joinCollections(unit, id, ctx.row.season_id, collections)
  if (ctx.section) {
    for (const name of item.people.slice(0, MOST_PEOPLE))
      await insertCredit(unit, { productionId: id, production: { title: item.title, state: 'draft' }, origin: '' }, { creditedName: name.slice(0, 120), role: ctx.row.kind === 'pretalx' ? 'Speaker' : 'Performer', sectionTermId: ctx.section }) // not-policy: a credited name's bound
  }
  ctx.made.set(item.productionRef, id)
  return id
}

/** IM2: an existing production takes the source's title and description, and nothing else. */
async function productionFor(unit: UnitView, item: ImportItem, ctx: ChunkContext): Promise<{ id: string, made: boolean }> {
  const madeHere = ctx.made.get(item.productionRef)
  if (madeHere) return { id: madeHere, made: true }
  const existing = await first<{ id: string, state: string }>('SELECT id, state FROM core_productions WHERE external_ref = ?', item.productionRef)
  if (!existing) return { id: await newProduction(unit, item, ctx), made: true }
  if (!ctx.touched.has(existing.id) && existing.state !== 'cancelled')
    await updateProduction(unit, existing.id, { title: item.title, ...(item.description !== null ? { description: item.description } : {}) })
  ctx.touched.add(existing.id)
  return { id: existing.id, made: false }
}

async function writeItem(unit: UnitView, item: ImportItem, ctx: ChunkContext): Promise<void> {
  const spaceId = ctx.mapping.rooms[item.room]!
  const venueId = ctx.venues.get(spaceId) ?? refuse('core.performance.space-unsuitable', `${item.room}: its space can no longer hold performances.`, { status: 422 })
  const production = await productionFor(unit, item, ctx)
  const existing = await first<{ id: string, state: string, starts_at: number, ends_at: number, space_id: string }>('SELECT id, state, starts_at, ends_at, space_id FROM core_performances WHERE external_ref = ?', item.performanceRef)
  if (!existing) {
    await createPerformance(unit, production.id, { venueId, spaceId, startsAt: item.startsAt, endsAt: item.endsAt, importId: ctx.row.id, externalRef: item.performanceRef }, { actorId: ctx.row.created_by, made: production.made ? {} : undefined })
    return
  }
  const moved = existing.starts_at !== item.startsAt || existing.ends_at !== item.endsAt || existing.space_id !== spaceId
  if (moved && (existing.state === 'draft' || existing.state === 'scheduled'))
    await updatePerformance(unit, existing.id, { venueId, spaceId, startsAt: item.startsAt, endsAt: item.endsAt }, ctx.actor)
}

async function failed(unit: UnitView, row: ImportRow, from: number, error: unknown): Promise<void> {
  if (!isRefusal(error)) throw error
  const now = await first<{ done: number, state: string }>('SELECT done, state FROM core_imports WHERE id = ?', row.id)
  if (!now || now.done !== from || now.state !== row.state) return // another delivery did this chunk
  unit.add(sql`UPDATE core_imports SET state = 'failed', failure = ${error.reason.slice(0, 300)} WHERE id = ${row.id} AND state = ${row.state} AND done = ${from}`) // not-policy: the column's bound
  unit.audit({ action: 'update', record: ['core.import', row.id], detail: { to: 'failed', at: from, code: error.code } })
}

/** The job's work: the next chunk of items written, then the next chunk queued, or the import marked applied. */
export async function applyChunk(unit: UnitView, importId: string, from: number, actor: Actor): Promise<void> {
  const row = await first<ImportRow>('SELECT * FROM core_imports WHERE id = ?', importId)
  if (!row || row.state !== 'applying' || row.done !== from) return
  const chunk = createUnit()
  try {
    const { items, mapping } = await placedItems(row)
    const budget = await useSetting('core.units.statement-limit') as number - 4 // not-policy: the import's own update, audit and next job
    const share: ImportItem[] = []
    for (let i = from, spent = 0; i < items.length && share.length < MOST_ITEMS && (!share.length || spent + cost(items[i]!) <= budget); i++) {
      spent += cost(items[i]!)
      share.push(items[i]!)
    }
    const ctx: ChunkContext = {
      row, mapping, actor, venues: new Map((await spacesOpen()).map(s => [s.id, s.venueId])),
      section: (await first<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'core.credit-section\' AND slug = \'cast\''))?.id ?? null,
      made: new Map(), touched: new Set(), slugs: new Set(), confirmNone: (JSON.parse(row.summary) as { confirmNone?: boolean }).confirmNone === true,
    }
    for (const item of share) await writeItem(chunk, item, ctx)
    const next = from + share.length
    const done = next >= items.length
    chunk.add(sql`UPDATE core_imports SET done = ${next}, state = ${done ? 'applied' : 'applying'}, applied_at = ${done ? nowMs() : null} WHERE id = ${row.id} AND state = 'applying' AND done = ${from}`).expect(1, CHANGED)
    if (!done) chunk.enqueue('core.apply-import', { importId, from: next }, { dedupeKey: `${importId}:apply:${next}` })
    else {
      const summary = JSON.parse(row.summary) as { new: number, updated: number }
      chunk.audit({ action: 'update', record: ['core.import', importId], detail: { to: 'applied' } })
      chunk.announce('core.import.applied', { importId, made: summary.new, updated: summary.updated }, { record: ['core.import', importId] })
    }
    await chunk.commit()
  }
  catch (error) {
    await failed(unit, row, from, error)
  }
}

/** What undo would not remove: anything it made that has left draft, and so may carry tickets, shifts or scans. */
export async function undoBlockers(importId: string): Promise<UndoBlocker[]> {
  return all<UndoBlocker>(`SELECT 'production' AS kind, id, title, NULL AS startsAt, id AS productionId FROM core_productions WHERE import_id = ?1 AND (state <> 'draft' OR published_at IS NOT NULL)
    UNION ALL SELECT 'performance', f.id, p.title, f.starts_at, p.id FROM core_performances f JOIN core_productions p ON p.id = f.production_id WHERE f.import_id = ?1 AND f.state <> 'draft'
    ORDER BY 3, 4 LIMIT 11`, importId) // not-policy: ten named, and a sign of more
}

/** Undo: refused while anything it made has left draft, naming them; otherwise removed in chunks. Updates stay. */
export async function undoImport(unit: UnitView, id: string): Promise<void> {
  const row = await importRow(id)
  if (row.state !== 'applied' && row.state !== 'failed') refuse('core.import.not-undoable', 'Only an applied or stopped import can be undone.', { status: 409 })
  await refuseWhileBusy(id)
  const blockers = await undoBlockers(id)
  if (blockers.length) {
    const named = blockers.slice(0, 10).map(b => b.title).join(', ') // not-policy: ten named in the refusal
    refuse('core.import.undo-blocked', `${named}${blockers.length > 10 ? ' and more' : ''} ${blockers.length === 1 ? 'is' : 'are'} no longer a draft, so may have tickets, shifts or scans.`, { status: 409, remedy: 'Cancel or withdraw them by hand first.' })
  }
  unit.add(sql`UPDATE core_imports SET state = 'undoing', done = 0, failure = NULL WHERE id = ${id} AND state = ${row.state}`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['core.import', id], detail: { to: 'undoing' } })
  unit.enqueue('core.undo-import', { importId: id }, { dedupeKey: `${id}:undo:0:${nowMs()}` })
}

/** The job's work for undo: up to a chunk of what it made removed, then the next chunk queued, or the import marked undone. */
export async function undoChunk(unit: UnitView, importId: string): Promise<void> {
  const row = await first<ImportRow>('SELECT * FROM core_imports WHERE id = ?', importId)
  if (!row || row.state !== 'undoing') return
  const chunk = createUnit()
  try {
    const productions = await all<{ id: string }>('SELECT id FROM core_productions WHERE import_id = ? ORDER BY id LIMIT ?', importId, UNDO_CHUNK)
    const performances = productions.length ? [] : await all<{ id: string }>('SELECT id FROM core_performances WHERE import_id = ? ORDER BY id LIMIT ?', importId, UNDO_CHUNK)
    for (const p of productions) await deleteProduction(chunk, p.id)
    for (const p of performances) await deletePerformance(chunk, p.id)
    const removed = productions.length + performances.length
    chunk.add(sql`UPDATE core_imports SET done = ${row.done + removed}, state = ${removed ? 'undoing' : 'undone'}, undone_at = ${removed ? null : nowMs()} WHERE id = ${importId} AND state = 'undoing' AND done = ${row.done}`).expect(1, CHANGED)
    if (removed) chunk.enqueue('core.undo-import', { importId }, { dedupeKey: `${importId}:undo:${row.done + removed}` })
    else {
      chunk.audit({ action: 'update', record: ['core.import', importId], detail: { to: 'undone', removed: row.done } })
      chunk.announce('core.import.undone', { importId, removed: row.done }, { record: ['core.import', importId] })
    }
    await chunk.commit()
  }
  catch (error) {
    await failed(unit, row, row.done, error)
  }
}
