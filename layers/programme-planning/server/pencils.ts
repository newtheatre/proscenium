// Rules P1, P2 and E4 to E7 (PP-12): a candidate pencilled on the board or in an offered slot, moved or
// rubbed out against the plan's version. A pencil holds its own times, yields to everything and tells nobody.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { createPerformance } from '#modules/core'
import { openingAround } from './board'
import { requireEntry, touchAt } from './plans'
import { requireSlot, runsIn } from './slots'
import type { EntryRow, Plan } from './plans'

const MINUTE = 60_000 // not-policy: a minute in milliseconds

export const pencilInput = z.object({ entryId: z.string(), spaceId: z.string(), startsAt: z.number().int(), option: z.number().int().min(1).max(3).default(1), version: z.number().int() }) // not-policy: the column's bounds

interface Pencil { id: string, entryId: string, shape: string, startsAt: number, endsAt: number, lineUpOf: string | null }

/** One of the plan's pencils, or a 404. */
export async function requirePencil(plan: Plan, id: string | undefined): Promise<Pencil> {
  const row = id
    ? await first<Pencil>(`SELECT c.id, c.entry_id AS entryId, e.shape, c.starts_at AS startsAt, c.ends_at AS endsAt, c.line_up_of AS lineUpOf FROM programme_planning_pencils c
        JOIN programme_planning_entries e ON e.id = c.entry_id WHERE c.id = ? AND e.plan_id = ?`, id, plan.id)
    : null
  if (!row) refuse('core.not-found', 'There is no such pencil on this plan.', { status: 404 })
  return row!
}

const SPACE = { code: 'programme-planning.pencil.space', reason: 'Choose a space that is in use and can hold performances.' }

/** P1: a candidate pencilled in a space for its running time. A decided entry is placed instead. */
export async function addPencil(unit: UnitView, plan: Plan, input: z.infer<typeof pencilInput>): Promise<string> {
  const entry = await requireEntry(plan, input.entryId)
  if (entry.state !== 'candidate')
    refuse('programme-planning.pencil.not-candidate', `${entry.title} has been decided.`, { status: 409, remedy: 'Place an accepted entry on the board instead.' })
  // PP-19: a drop-in is pencilled across the day's opening hours, so it needs no running time.
  const drop = entry.shape === 'drop-in' ? await openingAround(plan, input.startsAt) : null
  if (!drop && !entry.minutes) refuse('programme-planning.pencil.no-length', `${entry.title} has no running time.`, { status: 422, remedy: 'Give it a running time, then pencil it.' })
  const times = drop ?? { start: input.startsAt, end: input.startsAt + entry.minutes! * MINUTE }
  touchAt(unit, plan, input.version)
  const id = newId('pppc')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO programme_planning_pencils (id, entry_id, space_id, starts_at, ends_at, option, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM core_spaces WHERE id = ? AND state = 'active' AND performable = 1)`,
    params: [id, entry.id, input.spaceId, times.start, times.end, input.option, at, at, input.spaceId],
  }).expect(1, SPACE)
  unit.audit({ action: 'update', record: ['programme-planning.entry', entry.id], detail: { pencil: id } })
  return id
}

export const slotPencilInput = z.object({ entryId: z.string(), option: z.number().int().min(1).max(3).default(1), version: z.number().int() }) // not-policy: the column's bounds

/** P1 with P4: a candidate pencilled at each of a slot's runs, up to the performances it wants for that option. Pencils never fill a slot. */
export async function pencilInSlot(unit: UnitView, plan: Plan, slotId: string | undefined, input: z.infer<typeof slotPencilInput>): Promise<string[]> {
  const slot = await requireSlot(plan, slotId)
  const entry = await requireEntry(plan, input.entryId)
  if (entry.state !== 'candidate')
    refuse('programme-planning.pencil.not-candidate', `${entry.title} has been decided.`, { status: 409, remedy: 'Place an accepted entry in the slot instead.' })
  const dropIn = entry.shape === 'drop-in'
  if (!dropIn && !entry.minutes) refuse('programme-planning.pencil.no-length', `${entry.title} has no running time.`, { status: 422, remedy: 'Give it a running time, then pencil it.' })
  const { wanted, held } = (await first<{ wanted: number, held: number }>(`SELECT e.performances_wanted AS wanted,
      (SELECT count(*) FROM programme_planning_pencils c WHERE c.entry_id = e.id AND c.option = ?) AS held FROM programme_planning_entries e WHERE e.id = ?`, input.option, entry.id))!
  if (held >= wanted) refuse('programme-planning.pencil.enough', `${entry.title} already has ${wanted} pencilled as option ${input.option}.`, { status: 409, remedy: 'Rub some out first, or pencil it as another option.' })
  touchAt(unit, plan, input.version)
  const at = nowMs()
  const ids: string[] = []
  for (const run of (await runsIn(plan, slot, dropIn, entry.minutes)).slice(0, wanted - held)) {
    const id = newId('pppc')
    unit.add({
      sql: 'INSERT INTO programme_planning_pencils (id, entry_id, space_id, starts_at, ends_at, offered_slot_id, option, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      params: [id, entry.id, slot.spaceId, run.start, run.end, slot.id, input.option, at, at],
    })
    ids.push(id)
  }
  unit.audit({ action: 'update', record: ['programme-planning.entry', entry.id], detail: { slot: slot.id, pencils: ids.length } })
  return ids
}

/** P2: a pencil moved to another space or start, keeping its length. */
export async function movePencil(unit: UnitView, plan: Plan, id: string | undefined, input: { spaceId: string, startsAt: number, version: number }): Promise<void> {
  const pencil = await requirePencil(plan, id)
  if (pencil.lineUpOf) refuse('programme-planning.pencil.in-line-up', 'A pencil in a line-up keeps its host\'s time.', { status: 409, remedy: 'Rub it out and pencil it somewhere else.' })
  const to = pencil.shape === 'drop-in' ? await openingAround(plan, input.startsAt) : { start: input.startsAt, end: input.startsAt + (pencil.endsAt - pencil.startsAt) }
  touchAt(unit, plan, input.version)
  unit.add({
    sql: `UPDATE programme_planning_pencils SET space_id = ?, starts_at = ?, ends_at = ?, updated_at = ?
          WHERE id = ? AND EXISTS (SELECT 1 FROM core_spaces WHERE id = ? AND state = 'active' AND performable = 1)`,
    params: [input.spaceId, to.start, to.end, nowMs(), pencil.id, input.spaceId],
  }).expect(1, SPACE)
  unit.audit({ action: 'update', record: ['programme-planning.entry', pencil.entryId], detail: { pencilMoved: pencil.id } })
}

/** A pencil rubbed out. */
export async function removePencil(unit: UnitView, plan: Plan, id: string | undefined, version: number): Promise<void> {
  const pencil = await requirePencil(plan, id)
  touchAt(unit, plan, version)
  unit.add({ sql: 'DELETE FROM programme_planning_pencils WHERE id = ?', params: [pencil.id] }).expect(1)
  unit.audit({ action: 'update', record: ['programme-planning.entry', pencil.entryId], detail: { pencilRemoved: pencil.id } })
}

/** E4: the entry's first-option pencils become draft performances of its new production; every pencil then goes. */
export async function pencilsToDrafts(unit: UnitView, entry: EntryRow, productionId: string): Promise<string[]> {
  const pencils = await all<{ space_id: string, starts_at: number, ends_at: number, offered_slot_id: string | null }>(
    'SELECT space_id, starts_at, ends_at, offered_slot_id FROM programme_planning_pencils WHERE entry_id = ? AND option = 1 AND line_up_of IS NULL ORDER BY starts_at', entry.id)
  const made: string[] = []
  for (const p of pencils) {
    const performanceId = await createPerformance(unit, { productionId, spaceId: p.space_id, startsAt: p.starts_at, endsAt: p.ends_at, shape: entry.shape, made: { runningMinutes: entry.minutes } })
    // A pencil in a slot is placed in it while the slot has room for one more entry; otherwise it is placed on its own.
    unit.add({
      sql: `INSERT INTO programme_planning_placements (performance_id, entry_id, offered_slot_id, created_at, updated_at) SELECT ?, ?, (SELECT s.id FROM programme_planning_offered_slots s WHERE s.id = ?
          AND (SELECT count(DISTINCT entry_id) FROM programme_planning_placements WHERE offered_slot_id = s.id AND entry_id <> ?) < s.takes), ?, ?`,
      params: [performanceId, entry.id, p.offered_slot_id, entry.id, nowMs(), nowMs()],
    })
    made.push(performanceId)
  }
  rubOut(unit, entry.id)
  return made
}

/** E5 to E7: every pencil of an entry goes. */
export function rubOut(unit: UnitView, entryId: string): void {
  unit.add({ sql: 'DELETE FROM programme_planning_pencils WHERE entry_id = ?', params: [entryId] })
}
