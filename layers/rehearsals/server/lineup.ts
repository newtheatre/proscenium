// Who is called to a call (part 3, "Units and who is called"; rules C5, U1, U2, U4, N2): the running
// order's units call their people, others are named directly (a naming outlasts a unit), all on the team.
// The whole lineup is planned first, then written set-wise, so a refusal writes nothing.
import { sql } from 'drizzle-orm'
import { all, newId, nowMs, refuse, type UnitView } from '#kit'
import { canonicalAccount } from '#modules/core'
import { listTeam } from '#modules/productions'
import { callUnits } from './db/schema'
import type { Lineup } from '../shared/calls'

interface Target { id: string, productionId: string, scheduleId: string, startsAt: number, endsAt: number }
interface Called { accountId: string, source: 'unit' | 'added', fromAt: number | null, untilAt: number | null }
export interface LineupPlan {
  callId: string
  units: { unitId: string, atLocal: string | null }[]
  people: Called[]
  removed: string[]
  added: string[]
  /** Removed people who had been told about the call, and are told they no longer are (N2). */
  removedTold: string[]
  /** Kept people whose own times change, and the running order changing, each a change under N1. */
  retimed: string[]
  orderChanged: boolean
}

const rule = (id: string, reason: string, detail: Record<string, string> = {}): never => refuse('rehearsals.rule', reason, { status: 422, detail: { rule: id, ...detail } })
const ids = (list: string[]) => JSON.stringify(list)

/** U1: the running order's units, all of this schedule's breakdown; a cut unit may stay where it already was. */
async function checkUnits(call: Target, units: { unitId: string }[]): Promise<void> {
  const wanted = [...new Set(units.map(u => u.unitId))]
  if (wanted.length !== units.length) rule('U1', 'A unit is in the running order twice.')
  if (!wanted.length) return
  const found = await all<{ id: string, state: string, kept: number }>(
    `SELECT u.id, u.state, EXISTS (SELECT 1 FROM rehearsals_call_units cu WHERE cu.call_id = ? AND cu.unit_id = u.id) AS kept
      FROM rehearsals_units u WHERE u.schedule_id = ? AND u.id IN (SELECT value FROM json_each(?))`, call.id, call.scheduleId, ids(wanted))
  if (found.length !== wanted.length) rule('U1', 'Choose units from this production\'s breakdown.')
  if (found.some(u => u.state === 'cut' && !u.kept)) rule('U1', 'A cut unit cannot be added to a call.')
}

/** U4: a person's own times sit inside the call, release after call. */
function checkTimes(call: Target, people: Called[]): void {
  for (const p of people) {
    const inside = (t: number | null) => t === null || (t >= call.startsAt && t <= call.endsAt)
    if (!inside(p.fromAt) || !inside(p.untilAt) || (p.fromAt !== null && p.untilAt !== null && p.untilAt <= p.fromAt))
      rule('U4', 'A person\'s own times must sit inside the call, released after they are called.', { accountId: p.accountId })
  }
}

type Named = NonNullable<Lineup['people']>[number] & { timesOnly?: boolean }

/** The lineup a change asks for, checked against C5, U1, U2, U4 and N2. Nothing is written. */
export async function planLineup(call: Target, lineup: { units: NonNullable<Lineup['units']>, people: Named[], confirmRemoval?: boolean }): Promise<LineupPlan> {
  await checkUnits(call, lineup.units)
  const unitIds = lineup.units.map(u => u.unitId)
  const fromUnits = new Set((await all<{ account_id: string }>('SELECT DISTINCT account_id FROM rehearsals_unit_people WHERE unit_id IN (SELECT value FROM json_each(?))', ids(unitIds))).map(r => r.account_id))
  const named = new Map<string, { fromAt: number | null, untilAt: number | null, timesOnly?: boolean }>()
  for (const p of lineup.people) named.set(await canonicalAccount(p.accountId), { fromAt: p.fromAt, untilAt: p.untilAt, timesOnly: p.timesOnly })
  const direct = [...named].filter(([a, n]) => !n.timesOnly || fromUnits.has(a)).map(([a]) => a)
  const people: Called[] = [...new Set([...fromUnits, ...direct])].map(accountId => ({
    accountId, source: fromUnits.has(accountId) && (!named.has(accountId) || named.get(accountId)!.timesOnly) ? 'unit' : 'added', fromAt: named.get(accountId)?.fromAt ?? null, untilAt: named.get(accountId)?.untilAt ?? null,
  }))
  checkTimes(call, people)

  const current = await all<{ account_id: string, told_version: number, from_at: number | null, until_at: number | null }>('SELECT account_id, told_version, from_at, until_at FROM rehearsals_call_people WHERE call_id = ?', call.id)
  const before = new Set(current.map(r => r.account_id))
  const added = people.map(p => p.accountId).filter(a => !before.has(a))
  const team = new Set((await listTeam(call.productionId)).map(m => m.accountId))
  const outside = added.filter(a => !team.has(a))
  if (outside.length) refuse('rehearsals.not-on-team', 'Only the production\'s team can be called.', { status: 422, remedy: 'Add them to the team in the production first.', detail: { accountIds: outside.join(',') } })

  const keep = new Set(people.map(p => p.accountId))
  const removed = current.filter(r => !keep.has(r.account_id))
  const told = removed.filter(r => r.told_version >= 0).map(r => r.account_id)
  if (told.length && !lineup.confirmRemoval) refuse('rehearsals.confirm-removal', 'Some of the people taken off this call have already been told about it.', { status: 409, remedy: 'Confirm, and they are told they are no longer called.', detail: { accountIds: told.join(',') } })
  const was = new Map(current.map(r => [r.account_id, r]))
  const retimed = people.filter(p => was.has(p.accountId) && (was.get(p.accountId)!.from_at !== p.fromAt || was.get(p.accountId)!.until_at !== p.untilAt)).map(p => p.accountId)
  const order = await all<{ unit_id: string, at_local: string | null }>('SELECT unit_id, at_local FROM rehearsals_call_units WHERE call_id = ? ORDER BY sort', call.id)
  const orderChanged = JSON.stringify(order.map(u => [u.unit_id, u.at_local])) !== JSON.stringify(lineup.units.map(u => [u.unitId, u.atLocal]))
  return { callId: call.id, units: lineup.units, people, removed: removed.map(r => r.account_id), added, removedTold: told, retimed, orderChanged }
}

/** Writes a planned lineup in the caller's unit: the running order replaced, people kept, added or taken off. */
export function writeLineup(unit: UnitView, plan: LineupPlan): void {
  const at = nowMs()
  unit.add(sql`DELETE FROM rehearsals_call_units WHERE call_id = ${plan.callId}`)
  if (plan.units.length) unit.insertSet(callUnits, plan.units.map((u, sort) => ({ callId: plan.callId, unitId: u.unitId, sort, atLocal: u.atLocal })))
  unit.add(sql`DELETE FROM rehearsals_call_people WHERE call_id = ${plan.callId} AND account_id IN (SELECT value FROM json_each(${ids(plan.removed)}))`) // exact-account: ids read from these rows
  if (!plan.people.length) return
  const rows = JSON.stringify(plan.people.map(p => [newId('rhcp'), p.accountId, p.source, p.fromAt, p.untilAt]))
  unit.add(sql`INSERT INTO rehearsals_call_people (id, call_id, account_id, source, from_at, until_at, created_at, updated_at)
    SELECT json_extract(value, '$[0]'), ${plan.callId}, json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]'), json_extract(value, '$[4]'), ${at}, ${at} FROM json_each(${rows}) WHERE true
    ON CONFLICT (call_id, account_id) DO UPDATE SET source = excluded.source, from_at = excluded.from_at, until_at = excluded.until_at, updated_at = excluded.updated_at`)
}

/** After a call moves without a new lineup, own times that no longer sit inside it are cleared. */
export function clampTimes(unit: UnitView, callId: string, startsAt: number, endsAt: number): void {
  unit.add(sql`UPDATE rehearsals_call_people SET from_at = CASE WHEN from_at < ${startsAt} OR from_at > ${endsAt} THEN NULL ELSE from_at END,
      until_at = CASE WHEN until_at < ${startsAt} OR until_at > ${endsAt} THEN NULL ELSE until_at END, updated_at = ${nowMs()}
    WHERE call_id = ${callId} AND (from_at < ${startsAt} OR from_at > ${endsAt} OR until_at < ${startsAt} OR until_at > ${endsAt})`)
}

export interface Affected { callId: string, title: string | null, startsAt: number }

/**
 * U5: after a unit's people change (written earlier in the same unit), its draft calls follow at once
 * and the published calls still ahead are listed for the manager to choose from.
 */
export async function followUnit(unit: UnitView, unitId: string, change: { added: string[], removed: string[] }): Promise<Affected[]> {
  if (!change.added.length && !change.removed.length) return []
  const uses = await all<{ id: string, state: string, title: string | null, starts_at: number }>(
    `SELECT c.id, c.state, c.title, c.starts_at FROM rehearsals_calls c WHERE c.state IN ('draft', 'published') AND c.starts_at > ?
      AND c.id IN (SELECT call_id FROM rehearsals_call_units WHERE unit_id = ?) ORDER BY c.starts_at, c.id`, nowMs(), unitId)
  const drafts = uses.filter(c => c.state === 'draft').map(c => c.id)
  if (drafts.length && change.added.length) {
    const at = nowMs()
    const rows = JSON.stringify(drafts.flatMap(callId => change.added.map(accountId => [newId('rhcp'), callId, accountId])))
    unit.add(sql`INSERT INTO rehearsals_call_people (id, call_id, account_id, source, created_at, updated_at)
      SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), 'unit', ${at}, ${at} FROM json_each(${rows})
      WHERE json_extract(value, '$[1]') IN (SELECT id FROM rehearsals_calls WHERE state = 'draft')
      ON CONFLICT (call_id, account_id) DO NOTHING`)
  }
  if (drafts.length && change.removed.length) {
    const gone = sql`account_id IN (SELECT value FROM json_each(${ids(change.removed)}))` // exact-account: ids read from the unit's rows
    unit.add(sql`DELETE FROM rehearsals_call_people WHERE source = 'unit' AND ${gone}
      AND call_id IN (SELECT id FROM rehearsals_calls WHERE state = 'draft' AND id IN (SELECT value FROM json_each(${ids(drafts)})))
      AND NOT EXISTS (SELECT 1 FROM rehearsals_call_units cu JOIN rehearsals_unit_people up ON up.unit_id = cu.unit_id
        WHERE cu.call_id = rehearsals_call_people.call_id AND up.account_id = rehearsals_call_people.account_id)`)
  }
  return uses.filter(c => c.state === 'published').map(c => ({ callId: c.id, title: c.title, startsAt: c.starts_at }))
}
