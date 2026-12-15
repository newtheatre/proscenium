// Rules P3, P6, P7 and P8 (PP-04): an accepted entry placed on the board as a draft performance of its
// running time, moved, or removed, each against the version of the plan the screen loaded.
import { z } from 'zod'
import { first, nowMs, refuse } from '#kit'
import type { UnitOfWork } from '#kit'
import { createPerformance, deletePerformance, movePerformance } from '#modules/core'
import { openingAround } from './board'
import { clearLineUp } from './line-ups'
import { requireEntry, touchAt } from './plans'
import type { EntryRow, Plan } from './plans'

const MINUTE = 60_000 // not-policy: a minute in milliseconds

export const placeInput = z.object({ entryId: z.string(), spaceId: z.string(), startsAt: z.number().int(), version: z.number().int() })
export const moveInput = z.object({ spaceId: z.string(), startsAt: z.number().int(), version: z.number().int() })
export const removeInput = z.object({ version: z.number().int() })

interface Placed { performanceId: string, entryId: string, state: string, shape: string, startsAt: number, endsAt: number }

/** One of the plan's placements with its performance's state and times, or a 404. */
export async function requirePlacement(plan: Plan, performanceId: string | undefined): Promise<Placed> {
  const row = performanceId
    ? await first<Placed>(`SELECT pl.performance_id AS performanceId, pl.entry_id AS entryId, p.state, e.shape, p.starts_at AS startsAt, p.ends_at AS endsAt
        FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id JOIN core_performances p ON p.id = pl.performance_id
        WHERE pl.performance_id = ? AND e.plan_id = ? AND pl.line_up_item_id IS NULL`, performanceId, plan.id)
    : null
  if (!row) refuse('core.not-found', 'There is no such placement on this plan.', { status: 404 })
  return row!
}

/** A timed entry's start and end from its production's running time, or the entry's own. */
async function timedFrom(entry: EntryRow, startsAt: number): Promise<{ start: number, end: number }> {
  const minutes = (await first<{ minutes: number | null }>('SELECT coalesce(running_minutes, ?) AS minutes FROM core_productions WHERE id = ?', entry.minutes, entry.productionId))?.minutes ?? null
  if (!minutes) refuse('programme-planning.placement.no-length', `${entry.title} has no running time.`, { status: 422, remedy: 'Give it a running time, then place it.' })
  return { start: startsAt, end: startsAt + minutes! * MINUTE }
}

/** P3: a draft performance of the entry's production in that space, its length the entry's running time; a drop-in's, the day's opening hours (PP-19). */
export async function place(unit: UnitOfWork, plan: Plan, input: z.infer<typeof placeInput>): Promise<string> {
  const entry = await requireEntry(plan, input.entryId)
  if (entry.state !== 'accepted' || !entry.productionId)
    refuse('programme-planning.placement.not-accepted', `${entry.title} has not been accepted yet.`, { status: 409, remedy: 'Accept it first; until then it can only be pencilled.' })
  const times = entry.shape === 'drop-in' ? await openingAround(plan, input.startsAt) : await timedFrom(entry, input.startsAt)
  touchAt(unit, plan, input.version)
  const performanceId = await createPerformance(unit, { productionId: entry.productionId!, spaceId: input.spaceId, startsAt: times.start, endsAt: times.end, shape: entry.shape })
  unit.add({ sql: 'INSERT INTO programme_planning_placements (performance_id, entry_id, created_at, updated_at) VALUES (?, ?, ?, ?)', params: [performanceId, entry.id, nowMs(), nowMs()] })
  unit.audit({ action: 'create', record: ['programme-planning.entry', entry.id], detail: { placed: performanceId } })
  return performanceId
}

/** P6: a draft moves to a new space and start, keeping its length; a drop-in takes the new day's opening hours. A scheduled one is moved through core's reschedule. */
export async function move(unit: UnitOfWork, plan: Plan, performanceId: string | undefined, input: z.infer<typeof moveInput>): Promise<{ warnings: string[] }> {
  const placed = await requirePlacement(plan, performanceId)
  if (placed.state !== 'draft')
    refuse('programme-planning.placement.scheduled', 'This performance is already scheduled.', { status: 409, remedy: 'Reschedule it from the performance itself, which shows who is affected first.' })
  touchAt(unit, plan, input.version)
  const to = placed.shape === 'drop-in' ? await openingAround(plan, input.startsAt) : { start: input.startsAt, end: input.startsAt + (placed.endsAt - placed.startsAt) }
  const result = await movePerformance(unit, placed.performanceId, { spaceId: input.spaceId, startsAt: to.start, endsAt: to.end })
  unit.audit({ action: 'update', record: ['programme-planning.entry', placed.entryId], detail: { moved: placed.performanceId } })
  return result
}

/** P7: a draft placement and its performance go; a scheduled one is cancelled through core instead. */
export async function remove(unit: UnitOfWork, plan: Plan, performanceId: string | undefined, input: z.infer<typeof removeInput>): Promise<void> {
  const placed = await requirePlacement(plan, performanceId)
  if (placed.state !== 'draft')
    refuse('programme-planning.placement.scheduled', 'This performance is already scheduled.', { status: 409, remedy: 'Cancel it from the performance itself, which tells everyone it reaches.' })
  touchAt(unit, plan, input.version)
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE performance_id = ? AND entry_id = ?', params: [placed.performanceId, placed.entryId] }).expect(1)
  clearLineUp(unit, placed.performanceId)
  await deletePerformance(unit, placed.performanceId)
  unit.audit({ action: 'update', record: ['programme-planning.entry', placed.entryId], detail: { removed: placed.performanceId } })
}
