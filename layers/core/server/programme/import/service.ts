// A programme import (C-63): made from a spreadsheet or a pretalx schedule and previewed, its rooms,
// categories and tracks mapped, then applied and undone as bulk jobs. Everything it makes is a draft
// (IM1); importing the same source again updates by the source's own id (IM2).
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, theatreTimeZone, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { storedFileBytes, storeFile } from '../../files/service'
import { readCsv, readXlsx } from './table'
import { readPretalx, readSheet, type ImportItem, type ReadSource } from './sources'
import { fetchSchedule, MOST_BYTES } from './fetch'
import type { ImportKind, ImportMapping, ImportState, ImportSummary } from '../../../shared/programme-import'

export interface ImportRow {
  id: string
  kind: ImportKind
  file_id: string | null
  source_url: string | null
  season_id: string
  collection_id: string | null
  mapping: string
  summary: string
  state: ImportState
  done: number
  failure: string | null
  created_by: string | null
  created_at: number
  applied_at: number | null
  undone_at: number | null
}

export const SKIP = 'skip'
const MOST_ITEMS = 2000 // not-policy: the specification's ceiling on rows or sessions
const MOST_CLASHES = 100 // not-policy: enough to fix a file by, without a huge answer
const MEDIA = { csv: 'text/csv', xlsx: 'application/zip', json: 'application/json' } as const
export const NOT_FOUND = { code: 'core.import.not-found', reason: 'There is no such import.', status: 404 } as const
export const CHANGED = { code: 'core.import.changed', reason: 'Somebody else changed this import first.', remedy: 'Reload the page to see where it is now.' } as const

export async function importRow(id: string): Promise<ImportRow> {
  return await first<ImportRow>('SELECT * FROM core_imports WHERE id = ?', id) ?? refuse(NOT_FOUND.code, NOT_FOUND.reason, { status: NOT_FOUND.status })
}

const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4B // not-policy: a zip's "PK" signature

async function readBytes(kind: ImportKind, bytes: Uint8Array, zone: string, importId: string): Promise<ReadSource> {
  try {
    if (kind === 'pretalx') return readPretalx(JSON.parse(new TextDecoder().decode(bytes)))
    return readSheet(isZip(bytes) ? await readXlsx(bytes) : readCsv(new TextDecoder().decode(bytes)), zone, importId)
  }
  catch {
    return refuse('core.import.unreadable', kind === 'pretalx' ? 'That address does not give a pretalx schedule.' : 'The file is not a CSV or XLSX spreadsheet we can read.', {
      status: 422, remedy: kind === 'pretalx' ? 'Give the address of the event\'s schedule.' : 'Save it as CSV or XLSX, with the column headings on the first row.',
    })
  }
}

/** The import's source, read again from its kept file, so applying writes exactly what was previewed. */
export async function sourceOf(row: ImportRow): Promise<ReadSource> {
  const bytes = row.file_id ? await storedFileBytes(row.file_id, { type: 'core.import', id: row.id }) : null
  if (!bytes) refuse('core.import.file-gone', 'This import\'s file is no longer kept.', { status: 409, remedy: 'Start a new import from the file.' })
  return readBytes(row.kind, bytes, await theatreTimeZone(), row.id)
}

interface SpaceOption { id: string, venueId: string, name: string, venue: string, exclusive: number }

export const spacesOpen = () => all<SpaceOption>(`SELECT s.id, s.venue_id AS venueId, s.name, v.name AS venue, s.exclusive FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id
  WHERE s.state = 'active' AND s.performable = 1 AND v.state = 'active' ORDER BY lower(v.name), lower(s.name)`)

const key = (text: string) => text.trim().toLowerCase()
const distinct = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))

/** A first mapping: each name to the one space, category or collection of the same name, where there is exactly one. */
async function guessMapping(source: ReadSource): Promise<ImportMapping> {
  const spaces = await spacesOpen()
  const terms = await all<{ id: string, label: string }>('SELECT id, label FROM core_terms WHERE vocabulary_key = \'core.production-category\' AND retired_at IS NULL AND merged_into_id IS NULL')
  const collections = await all<{ id: string, name: string }>('SELECT id, name FROM core_collections WHERE state <> \'archived\'')
  const only = <T>(found: T[]) => (found.length === 1 ? found[0] : undefined)
  const rooms: Record<string, string> = {}
  for (const room of distinct(source.items.map(i => i.room))) {
    const space = only(spaces.filter(s => key(s.name) === key(room) || key(`${s.venue} ${s.name}`) === key(room)))
    if (space) rooms[room] = space.id
  }
  const categories: Record<string, string> = {}
  for (const name of distinct(source.items.map(i => i.category))) {
    const term = only(terms.filter(t => key(t.label) === key(name)))
    if (term) categories[name] = term.id
  }
  const tracks: Record<string, string> = {}
  for (const name of distinct(source.items.map(i => i.track))) {
    const collection = only(collections.filter(c => key(c.name) === key(name)))
    if (collection) tracks[name] = collection.id
  }
  return { rooms, categories, tracks }
}

interface Existing { title: string, description: string | null, startsAt?: number, endsAt?: number, spaceId?: string }

async function existingByRef(items: ImportItem[]): Promise<{ productions: Map<string, Existing>, performances: Map<string, Existing> }> {
  const productions = new Map((await all<{ external_ref: string, title: string, description: string | null }>(
    'SELECT external_ref, title, description FROM core_productions WHERE external_ref IN (SELECT value FROM json_each(?))', JSON.stringify(distinct(items.map(i => i.productionRef))),
  )).map(r => [r.external_ref, { title: r.title, description: r.description }]))
  const performances = new Map((await all<{ external_ref: string, starts_at: number, ends_at: number, space_id: string }>(
    'SELECT external_ref, starts_at, ends_at, space_id FROM core_performances WHERE external_ref IN (SELECT value FROM json_each(?))', JSON.stringify(items.map(i => i.performanceRef)),
  )).map(r => [r.external_ref, { title: '', description: null, startsAt: r.starts_at, endsAt: r.ends_at, spaceId: r.space_id }]))
  return { productions, performances }
}

type Placed = ImportItem & { spaceId: string }

/** IM3: clashes the preview can see, with scheduled performances and between the file's own dates, in exclusive spaces. */
async function clashesOf(placed: Placed[], spaces: Map<string, SpaceOption>): Promise<ImportSummary['clashes']> {
  const exclusive = placed.filter(i => spaces.get(i.spaceId)?.exclusive)
  if (!exclusive.length) return []
  const from = Math.min(...exclusive.map(i => i.startsAt))
  const until = Math.max(...exclusive.map(i => i.endsAt))
  const scheduled = await all<{ space_id: string, starts_at: number, ends_at: number, title: string, external_ref: string | null }>(
    `SELECT f.space_id, f.starts_at, f.ends_at, p.title, f.external_ref FROM core_performances f JOIN core_productions p ON p.id = f.production_id
      WHERE f.state = 'scheduled' AND f.space_id IN (SELECT value FROM json_each(?)) AND f.ends_at > ? AND f.starts_at < ?`,
    JSON.stringify(distinct(exclusive.map(i => i.spaceId))), from, until,
  )
  const clashes: ImportSummary['clashes'] = []
  for (const item of exclusive) {
    const overlaps = (o: { spaceId: string, startsAt: number, endsAt: number }) => o.spaceId === item.spaceId && o.startsAt < item.endsAt && item.startsAt < o.endsAt
    const other = scheduled.find(s => s.external_ref !== item.performanceRef && overlaps({ spaceId: s.space_id, startsAt: s.starts_at, endsAt: s.ends_at }))?.title
      ?? exclusive.find(o => o !== item && overlaps(o))?.title
    if (other) clashes.push({ line: item.line, title: item.title, with: other })
    if (clashes.length >= MOST_CLASHES) break
  }
  return clashes
}

/** The preview: what applying would make, update or leave, and each row refused with why (part 3's import table). */
export async function previewOf(source: ReadSource, mapping: ImportMapping): Promise<ImportSummary> {
  const spaces = new Map((await spacesOpen()).map(s => [s.id, s]))
  const refused = [...source.refused]
  const placed: Placed[] = []
  let skipped = 0
  for (const item of source.items) {
    const spaceId = mapping.rooms[item.room]
    if (spaceId === SKIP) skipped++
    else if (!spaceId || !spaces.has(spaceId)) refused.push({ line: item.line, reason: 'room-unmapped' })
    else placed.push({ ...item, spaceId })
  }
  const existing = await existingByRef(placed)
  let made = 0
  let updated = 0
  for (const item of placed) {
    const date = existing.performances.get(item.performanceRef)
    const production = existing.productions.get(item.productionRef)
    if (!date) made++
    else if (date.startsAt !== item.startsAt || date.endsAt !== item.endsAt || date.spaceId !== item.spaceId || production?.title !== item.title || (item.description !== null && production?.description !== item.description)) updated++
  }
  return {
    total: source.items.length + source.refused.length + source.unscheduled, new: made, updated, unchanged: placed.length - made - updated, skipped, unscheduled: source.unscheduled,
    refused: refused.sort((a, b) => a.line - b.line), clashes: await clashesOf(placed, spaces),
    rooms: distinct(source.items.map(i => i.room)), categories: distinct(source.items.map(i => i.category)), tracks: distinct(source.items.map(i => i.track)),
  }
}

export interface NewImport { kind: ImportKind, seasonId: string, collectionId: string | null, file?: string, url?: string }

async function sourceBytes(input: NewImport): Promise<{ bytes: Uint8Array, media: string, url: string | null }> {
  if (input.kind === 'pretalx') {
    const fetched = await fetchSchedule(input.url ?? '')
    return { bytes: fetched.bytes, media: MEDIA.json, url: fetched.address }
  }
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(input.file ?? ''), c => c.charCodeAt(0))
  }
  catch {
    return refuse('core.import.unreadable', 'The file could not be read.', { status: 422 })
  }
  if (!bytes.length) refuse('core.import.unreadable', 'The file is empty.', { status: 422 })
  if (bytes.length > MOST_BYTES) refuse('core.import.too-large', 'The file is larger than 2 MB.', { status: 422, remedy: 'Split it into smaller files.' })
  return { bytes, media: isZip(bytes) ? MEDIA.xlsx : MEDIA.csv, url: null }
}

async function checkPlace(seasonId: string, collectionId: string | null): Promise<void> {
  if (!await first('SELECT 1 FROM core_seasons WHERE id = ?', seasonId)) refuse('core.import.season-unknown', 'Choose the season the programme belongs to.', { status: 422, fields: { seasonId: 'Choose a season.' } })
  if (collectionId && !await first('SELECT 1 FROM core_collections WHERE id = ? AND (season_id IS NULL OR season_id = ?)', collectionId, seasonId))
    refuse('core.import.collection-unknown', 'Choose a collection of this season, or none.', { status: 422, fields: { collectionId: 'Choose a collection of this season.' } })
}

/** No import starts while another is applying or undoing: each would act on the other's half-done rows. */
export async function refuseWhileBusy(except: string | null = null): Promise<void> {
  const busy = await first<{ state: string }>('SELECT state FROM core_imports WHERE state IN (\'applying\', \'undoing\') AND id IS NOT ? LIMIT 1', except)
  if (busy) refuse('core.import.busy', `Another programme import is still being ${busy.state === 'undoing' ? 'undone' : 'applied'}.`, { status: 409, remedy: 'Wait for it to finish, then try again.' })
}

/** A new import, previewed: the source read and kept as a file, a first mapping guessed, nothing made yet. */
export async function createImport(unit: UnitView, input: NewImport, actorId: string | null): Promise<string> {
  await checkPlace(input.seasonId, input.collectionId)
  await refuseWhileBusy()
  const zone = await theatreTimeZone()
  const id = newId('imp')
  const { bytes, media, url } = await sourceBytes(input)
  const source = await readBytes(input.kind, bytes, zone, id)
  if (source.items.length + source.refused.length > MOST_ITEMS) refuse('core.import.too-many', `A programme may have at most ${MOST_ITEMS} rows or sessions.`, { status: 422, remedy: 'Split it into smaller files.' })
  if (!source.items.length && !source.refused.length) refuse('core.import.empty', 'There is nothing to import in it.', { status: 422, remedy: 'Check the column headings are on the first row.' })
  const mapping = await guessMapping(source)
  const summary = await previewOf(source, mapping)
  const keep = (await useSetting('core.import.keep-files') as number) * 1000 // not-policy: seconds to milliseconds
  unit.add(sql`INSERT INTO core_imports (id, kind, source_url, season_id, collection_id, mapping, summary, state, created_by, created_at)
    VALUES (${id}, ${input.kind}, ${url}, ${input.seasonId}, ${input.collectionId}, ${JSON.stringify(mapping)}, ${JSON.stringify(summary)}, 'previewed', ${actorId}, ${nowMs()})`)
  const fileId = await storeFile(unit, { slot: 'core.programme-import', ownerType: 'core.import', ownerId: id, bytes, mediaType: media, expiresAt: nowMs() + keep })
  unit.add(sql`UPDATE core_imports SET file_id = ${fileId} WHERE id = ${id}`)
  unit.audit({ action: 'create', record: ['core.import', id], detail: { kind: input.kind, rows: summary.total } })
  return id
}

/** A new mapping, checked against what exists, and the preview again. */
export async function setMapping(unit: UnitView, id: string, mapping: ImportMapping): Promise<ImportSummary> {
  const row = await importRow(id)
  if (row.state !== 'previewed') refuse('core.import.not-previewed', 'Only an import not yet applied can be mapped again.', { status: 409 })
  const spaces = new Set((await spacesOpen()).map(s => s.id))
  const badRoom = Object.entries(mapping.rooms).find(([, to]) => to !== SKIP && !spaces.has(to))
  if (badRoom) refuse('core.import.space-unsuitable', `${badRoom[0]}: choose a space that is in use and can hold performances, or Skip.`, { status: 422 })
  const terms = Object.values(mapping.categories)
  if (terms.length && (await all('SELECT id FROM core_terms WHERE vocabulary_key = \'core.production-category\' AND id IN (SELECT value FROM json_each(?))', JSON.stringify(terms))).length !== new Set(terms).size)
    refuse('core.import.category-unknown', 'Choose categories from the list.', { status: 422 })
  const collections = Object.values(mapping.tracks)
  if (collections.length && (await all('SELECT id FROM core_collections WHERE id IN (SELECT value FROM json_each(?)) AND (season_id IS NULL OR season_id = ?)', JSON.stringify(collections), row.season_id)).length !== new Set(collections).size)
    refuse('core.import.collection-unknown', 'Choose collections of this season.', { status: 422 })
  const summary = await previewOf(await sourceOf(row), mapping)
  unit.add(sql`UPDATE core_imports SET mapping = ${JSON.stringify(mapping)}, summary = ${JSON.stringify(summary)} WHERE id = ${id} AND state = 'previewed'`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['core.import', id], detail: { mapped: true } })
  return summary
}
