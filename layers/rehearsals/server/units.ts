// The breakdown (part 5, RH-08, RH-09, rule U2): a schedule's units of the script and who is in each.
// Only the production's current team may be in a unit; a unit a call uses is cut, never deleted.
import { sql } from 'drizzle-orm'
import { all, first, nowMs, refuse, type UnitView } from '#kit'
import { listTeam, type TeamRow } from '#modules/productions'
import { unitPeople, units } from './db/schema'
import { followUnit, type Affected } from './lineup'
import { activeSchedule, getSchedule, type Schedule } from './schedules'
import type { ParsedUnit, UnitChange, UnitInput, UnitPeopleInput } from '../shared/units'

export interface Unit { id: string, label: string, name: string | null, groupLabel: string | null, pages: string | null, minutes: number | null, sort: number, state: 'active' | 'cut' }
export interface Member { unitId: string, accountId: string, part: string | null }
export interface Breakdown { schedule: Schedule | null, units: Unit[], members: Member[], team: TeamRow[] }

interface UnitRow { id: string, label: string, name: string | null, group_label: string | null, pages: string | null, minutes: number | null, sort: number, state: 'active' | 'cut' }
const toUnit = (r: UnitRow): Unit => ({ id: r.id, label: r.label, name: r.name, groupLabel: r.group_label, pages: r.pages, minutes: r.minutes, sort: r.sort, state: r.state })

const TAKEN = 'Another unit already has this label.'

export async function breakdownOf(productionId: string): Promise<Breakdown> {
  const schedule = await getSchedule(productionId)
  const team = await listTeam(productionId)
  if (!schedule) return { schedule, units: [], members: [], team }
  const rows = await all<UnitRow>('SELECT * FROM rehearsals_units WHERE schedule_id = ? ORDER BY sort, label COLLATE NOCASE', schedule.id)
  const members = await all<{ unit_id: string, account_id: string, part: string | null }>(
    'SELECT p.unit_id, p.account_id, p.part FROM rehearsals_unit_people p JOIN rehearsals_units u ON u.id = p.unit_id WHERE u.schedule_id = ? ORDER BY p.unit_id, p.account_id', schedule.id)
  return { schedule, units: rows.map(toUnit), members: members.map(m => ({ unitId: m.unit_id, accountId: m.account_id, part: m.part })), team }
}

/** A unit of this production's schedule, or not found. */
export async function requireUnit(productionId: string, unitId: string): Promise<Unit & { scheduleId: string }> {
  const row = await first<UnitRow & { schedule_id: string }>('SELECT u.* FROM rehearsals_units u JOIN rehearsals_schedules s ON s.id = u.schedule_id WHERE u.id = ? AND s.production_id = ?', unitId, productionId)
  if (!row) refuse('core.not-found', 'There is no such unit.', { status: 404 })
  return { ...toUnit(row!), scheduleId: row!.schedule_id }
}

/** RH-08: units added at the end of the breakdown; a label the schedule already has is skipped and named. */
export async function addUnits(unit: UnitView, productionId: string, given: (UnitInput | ParsedUnit)[]): Promise<{ ids: string[], skipped: string[] }> {
  const schedule = await activeSchedule(productionId)
  const taken = new Set((await all<{ label: string }>('SELECT lower(label) AS label FROM rehearsals_units WHERE schedule_id = ?', schedule.id)).map(r => r.label))
  const [last] = await all<{ sort: number | null }>('SELECT max(sort) AS sort FROM rehearsals_units WHERE schedule_id = ?', schedule.id)
  const skipped: string[] = []
  const fresh: (UnitInput | ParsedUnit)[] = []
  for (const u of given) {
    if (taken.has(u.label.toLowerCase())) skipped.push(u.label)
    else {
      taken.add(u.label.toLowerCase())
      fresh.push(u)
    }
  }
  if (!fresh.length) return { ids: [], skipped }
  const start = (last?.sort ?? 0) + 1
  const ids = unit.insertSet(units, fresh.map((u, n) => ({
    scheduleId: schedule.id, label: u.label, name: u.name, groupLabel: u.groupLabel,
    pages: 'pages' in u ? u.pages : null, minutes: 'minutes' in u ? u.minutes : null, sort: start + n,
  })))
  unit.audit({ action: 'create', record: ['rehearsals.schedule', schedule.id], detail: { units: ids.length } })
  return { ids, skipped }
}

export async function changeUnit(unit: UnitView, productionId: string, unitId: string, change: UnitChange): Promise<void> {
  const found = await requireUnit(productionId, unitId)
  await activeSchedule(productionId)
  if (change.label !== undefined && await first('SELECT 1 FROM rehearsals_units WHERE schedule_id = ? AND lower(label) = lower(?) AND id <> ?', found.scheduleId, change.label, unitId))
    refuse('rehearsals.unit-label-taken', TAKEN, { status: 409, fields: { label: TAKEN } })
  const next = { ...found, ...change }
  unit.add(sql`UPDATE rehearsals_units SET label = ${next.label}, name = ${next.name}, group_label = ${next.groupLabel}, pages = ${next.pages}, minutes = ${next.minutes},
      state = ${next.state}, updated_at = ${nowMs()}
    WHERE id = ${unitId} AND schedule_id IN (SELECT id FROM rehearsals_schedules WHERE production_id = ${productionId} AND state = 'active')`)
    .expect(1, { code: 'rehearsals.closed', reason: 'This rehearsal schedule is closed.' })
  unit.audit({ action: 'update', record: ['rehearsals.schedule', found.scheduleId], detail: { unit: unitId } })
}

/** A unit no call has used goes; one a call has used is refused, to be cut instead. */
export async function deleteUnit(unit: UnitView, productionId: string, unitId: string): Promise<void> {
  const found = await requireUnit(productionId, unitId)
  await activeSchedule(productionId)
  const IN_USE = { code: 'rehearsals.unit-in-use', reason: 'A call uses this unit.', remedy: 'Cut it instead: it leaves the picker and still labels its calls.' }
  if (await first('SELECT 1 FROM rehearsals_call_units WHERE unit_id = ?', unitId)) refuse(IN_USE.code, IN_USE.reason, { status: 409, remedy: IN_USE.remedy })
  unit.add(sql`DELETE FROM rehearsals_unit_people WHERE unit_id = ${unitId}`)
  unit.add(sql`DELETE FROM rehearsals_units WHERE id = ${unitId} AND NOT EXISTS (SELECT 1 FROM rehearsals_call_units WHERE unit_id = ${unitId})`).expect(1, IN_USE)
  unit.audit({ action: 'delete', record: ['rehearsals.schedule', found.scheduleId], detail: { unit: unitId } })
}

/** The breakdown's order: the units named, in the order given, first; ids of another schedule do nothing. */
export async function orderUnits(unit: UnitView, productionId: string, ids: string[]): Promise<void> {
  const schedule = await activeSchedule(productionId)
  unit.add(sql`UPDATE rehearsals_units SET sort = (SELECT CAST(o.key AS INTEGER) + 1 FROM json_each(${JSON.stringify(ids)}) o WHERE o.value = rehearsals_units.id), updated_at = ${nowMs()}
    WHERE schedule_id = ${schedule.id} AND id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`)
  unit.audit({ action: 'update', record: ['rehearsals.schedule', schedule.id], detail: { ordered: ids.length } })
}

/** RH-09, RH-14: the unit's whole set of people; its drafts follow and its published calls ahead are listed (U5). */
export async function setUnitPeople(unit: UnitView, productionId: string, unitId: string, input: UnitPeopleInput): Promise<{ added: string[], removed: string[], published: Affected[] }> {
  const found = await requireUnit(productionId, unitId)
  await activeSchedule(productionId)
  const team = new Set((await listTeam(productionId)).map(m => m.accountId))
  const outside = input.people.map(p => p.accountId).filter(a => !team.has(a))
  if (outside.length) refuse('rehearsals.not-on-team', 'Only the production\'s team can be in a unit.', { status: 422, remedy: 'Add them to the team in the production first.', detail: { accountIds: outside.join(',') } })
  const before = new Set((await all<{ account_id: string }>('SELECT account_id FROM rehearsals_unit_people WHERE unit_id = ?', unitId)).map(r => r.account_id))
  const after = new Map(input.people.map(p => [p.accountId, p.part]))
  unit.add(sql`DELETE FROM rehearsals_unit_people WHERE unit_id = ${unitId}`)
  if (after.size) unit.insertSet(unitPeople, [...after].map(([accountId, part]) => ({ unitId, accountId, part })))
  const added = [...after.keys()].filter(a => !before.has(a))
  const removed = [...before].filter(a => !after.has(a))
  const published = await followUnit(unit, unitId, { added, removed })
  unit.audit({ action: 'update', record: ['rehearsals.schedule', found.scheduleId], detail: { unit: unitId, added: added.length, removed: removed.length, published: published.length } })
  return { added, removed, published }
}
