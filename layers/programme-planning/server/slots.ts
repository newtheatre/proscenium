// Screens 7 and 8 (PP-17): the offered slots a season's call holds out, each a space, a run of days, a
// pattern of start times and how many entries it takes. Edited against the board's version (P8).
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { SLOT_LIMITS, slotTimes } from '../shared/slots'
import type { OfferedSlot, SlotPattern } from '../shared/slots'
import { touchAt } from './plans'
import type { Plan } from './plans'

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a date's shape
const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) // not-policy: a time's shape
const pattern = z.array(z.object({ days: z.array(z.number().int().min(1).max(7)).min(1).max(7), times: z.array(TIME).min(1).max(6) })).min(1).max(12) // not-policy: core's run pattern bounds
const fields = {
  label: z.string().trim().min(1).max(SLOT_LIMITS.label),
  spaceId: z.string().min(1),
  firstDay: DATE,
  lastDay: DATE,
  pattern,
  takes: z.number().int().min(1).max(SLOT_LIMITS.takes),
}
export const slotInput = z.object({ ...fields, takes: fields.takes.default(1), version: z.number().int() })
export const slotChange = z.object({ ...fields, version: z.number().int() }).partial({ label: true, spaceId: true, firstDay: true, lastDay: true, pattern: true, takes: true })
export const slotRemove = z.object({ version: z.number().int() })

interface SlotRow { id: string, label: string, spaceId: string, space: string, venue: string, firstDay: string, lastDay: string, pattern: string, takes: number, taken: number }

const SELECT = `SELECT s.id, s.label, s.space_id AS spaceId, sp.name AS space, v.name AS venue, s.first_day AS firstDay, s.last_day AS lastDay, s.pattern, s.takes,
    (SELECT count(DISTINCT p.entry_id) FROM programme_planning_placements p WHERE p.offered_slot_id = s.id) AS taken
  FROM programme_planning_offered_slots s JOIN core_spaces sp ON sp.id = s.space_id JOIN core_venues v ON v.id = sp.venue_id`
const toSlot = (r: SlotRow): OfferedSlot => {
  const lines = JSON.parse(r.pattern) as SlotPattern[]
  return { ...r, pattern: lines, performances: slotTimes(r.firstDay, r.lastDay, lines).length }
}

export async function slotsOf(planId: string): Promise<OfferedSlot[]> {
  return (await all<SlotRow>(`${SELECT} WHERE s.plan_id = ? ORDER BY s.sort, lower(s.label), s.id`, planId)).map(toSlot)
}

async function requireSlot(plan: Plan, id: string | undefined): Promise<OfferedSlot> {
  const row = id ? await first<SlotRow>(`${SELECT} WHERE s.id = ? AND s.plan_id = ?`, id, plan.id) : null
  if (!row) refuse('core.not-found', 'There is no such slot on this plan.', { status: 404 })
  return toSlot(row!)
}

const SPACE = { code: 'programme-planning.slot.space', reason: 'Choose a space that is in use and can hold performances.' }
const IN_USE = { code: 'programme-planning.slot.in-use', reason: 'A show is placed in this slot.' }

async function checkShape(plan: Plan, slot: { label: string, firstDay: string, lastDay: string, pattern: SlotPattern[] }, except: string | null) {
  if (slot.lastDay < slot.firstDay || slot.firstDay < plan.boardFrom || slot.lastDay > plan.boardTo)
    refuse('programme-planning.slot.dates', `A slot runs between ${plan.boardFrom} and ${plan.boardTo}, its last day on or after its first.`, { status: 422, fields: { lastDay: 'Choose days inside the plan.' } })
  if (!slotTimes(slot.firstDay, slot.lastDay, slot.pattern).length)
    refuse('programme-planning.slot.empty', 'The pattern gives no performances on these days.', { status: 422, fields: { pattern: 'Choose days of the week that fall in the slot.' } })
  if (await first('SELECT 1 FROM programme_planning_offered_slots WHERE plan_id = ? AND lower(label) = lower(?) AND id IS NOT ?', plan.id, slot.label, except))
    refuse('programme-planning.slot.label-taken', 'This plan already has a slot with that name.', { status: 409, fields: { label: 'Choose another name.' } })
}

/** A new offered slot, last in the plan's order. */
export async function addSlot(unit: UnitView, plan: Plan, input: z.infer<typeof slotInput>): Promise<string> {
  await checkShape(plan, input, null)
  touchAt(unit, plan, input.version)
  const id = newId('ppsl')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO programme_planning_offered_slots (id, plan_id, label, space_id, first_day, last_day, pattern, takes, sort, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, (SELECT coalesce(max(sort), 0) + 1 FROM programme_planning_offered_slots WHERE plan_id = ?), ?, ?
          WHERE EXISTS (SELECT 1 FROM core_spaces WHERE id = ? AND state = 'active' AND performable = 1)`,
    params: [id, plan.id, input.label, input.spaceId, input.firstDay, input.lastDay, JSON.stringify(input.pattern), input.takes, plan.id, at, at, input.spaceId],
  }).expect(1, SPACE)
  unit.audit({ action: 'create', record: ['programme-planning.plan', plan.id], detail: { slot: id } })
  return id
}

/** A slot's name and how many it takes change freely; its space, days and times only while nothing is placed in it. */
export async function changeSlot(unit: UnitView, plan: Plan, id: string | undefined, input: z.infer<typeof slotChange>): Promise<void> {
  const slot = await requireSlot(plan, id)
  const next = { ...slot, ...input }
  const moves = (['spaceId', 'firstDay', 'lastDay'] as const).some(k => input[k] !== undefined && input[k] !== slot[k])
    || (input.pattern !== undefined && JSON.stringify(input.pattern) !== JSON.stringify(slot.pattern))
  await checkShape(plan, next, slot.id)
  if (moves && slot.taken) refuse(IN_USE.code, `${IN_USE.reason} Its space, days and times stay while it does.`, { status: 409, remedy: 'Take the shows out of the slot first, or make a new slot.' })
  if (next.takes < slot.taken) refuse('programme-planning.slot.takes', `This slot already holds ${slot.taken}.`, { status: 409, fields: { takes: `At least ${slot.taken}.` } })
  touchAt(unit, plan, input.version)
  unit.add({
    sql: `UPDATE programme_planning_offered_slots SET label = ?, space_id = ?, first_day = ?, last_day = ?, pattern = ?, takes = ?, updated_at = ?
          WHERE id = ? AND EXISTS (SELECT 1 FROM core_spaces WHERE id = ? AND state = 'active' AND performable = 1)
          AND (SELECT count(DISTINCT entry_id) FROM programme_planning_placements WHERE offered_slot_id = ?) <= ?`,
    params: [next.label, next.spaceId, next.firstDay, next.lastDay, JSON.stringify(next.pattern), next.takes, nowMs(), slot.id, next.spaceId, slot.id, moves ? 0 : next.takes],
  }).expect(1, moves ? IN_USE : SPACE)
  unit.audit({ action: 'update', record: ['programme-planning.plan', plan.id], detail: { slot: slot.id, moved: moves } })
}

/** A slot taken away, with the entries' choices of it; a pencil in it stays where it is. Refused while a show is placed in it. */
export async function removeSlot(unit: UnitView, plan: Plan, id: string | undefined, version: number): Promise<void> {
  const slot = await requireSlot(plan, id)
  if (slot.taken) refuse(IN_USE.code, IN_USE.reason, { status: 409, remedy: 'Take the shows out of the slot first.' })
  touchAt(unit, plan, version)
  unit.add({ sql: 'DELETE FROM programme_planning_slot_choices WHERE offered_slot_id = ?', params: [slot.id] })
  unit.add({ sql: 'UPDATE programme_planning_pencils SET offered_slot_id = NULL WHERE offered_slot_id = ?', params: [slot.id] })
  unit.add({ sql: 'DELETE FROM programme_planning_offered_slots WHERE id = ? AND NOT EXISTS (SELECT 1 FROM programme_planning_placements WHERE offered_slot_id = ?)', params: [slot.id, slot.id] })
    .expect(1, IN_USE)
  unit.audit({ action: 'delete', record: ['programme-planning.plan', plan.id], detail: { slot: slot.id } })
}
