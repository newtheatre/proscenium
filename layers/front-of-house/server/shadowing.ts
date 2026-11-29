// FH-51: shadowed shifts. The lead, or a manager, confirms that someone checked in shadowed (SH2);
// nobody confirms their own, and nothing changes once the night report is signed off.
import { all, first, nowMs, refuse, requireAbility, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const NOT_YOURS = 'You cannot confirm that you shadowed: the lead or a manager does.'

/** Ticks or clears Shadowed on one shadowing assignment tonight. */
export async function confirmShadow(unit: UnitView, actor: Actor, input: { assignmentId: string, confirmed: boolean }): Promise<void> {
  const row = await first<{ account_id: string, shadowing: number, state: string, performance_id: string | null, confirmed_at: number | null, signed: number }>(
    `SELECT a.account_id, a.shadowing, a.state, s.performance_id, a.shadow_confirmed_at AS confirmed_at,
        EXISTS (SELECT 1 FROM front_of_house_night_reports r WHERE r.performance_id = s.performance_id AND r.state = 'signed_off') AS signed
      FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id WHERE a.id = ?`, input.assignmentId)
  if (!row) refuse('core.not-found', 'There is no such place on a shift.', { status: 404 })
  if (!row.shadowing) refuse('front-of-house.not-shadowing', 'This person is not shadowing on this shift.', { status: 409 })
  if (!row.performance_id) refuse('front-of-house.not-shadowing', 'Only a shift at a performance is shadowed.', { status: 409 })
  await requireAbility(actor, 'front-of-house.shadow.confirm', ['core.performance', row.performance_id])
  if (actor.accountId && await first(`SELECT 1 WHERE ?2 IN (${accountScopeSql('?1')})`, actor.accountId, row.account_id))
    refuse('core.access.own-record', NOT_YOURS, { status: 403 })
  if (!['checked_in', 'worked'].includes(row.state)) refuse('front-of-house.not-checked-in', 'Mark them arrived first; shadowing is confirmed after check-in.', { status: 409 })
  if (row.signed) refuse('front-of-house.night-report-signed', 'Tonight\'s report is signed off, so shadowing can no longer change.', { status: 409 })
  const at = nowMs()
  unit.add({
    sql: `UPDATE front_of_house_assignments SET shadow_confirmed_by = ?, shadow_confirmed_at = ?, updated_at = ? WHERE id = ? AND shadowing = 1
      AND NOT EXISTS (SELECT 1 FROM front_of_house_night_reports r JOIN front_of_house_shifts s ON s.performance_id = r.performance_id
        WHERE s.id = front_of_house_assignments.shift_id AND r.state = 'signed_off')`,
    params: [input.confirmed ? actor.accountId ?? null : null, input.confirmed ? at : null, at, input.assignmentId],
  }).expect(1, { code: 'front-of-house.night-report-signed', reason: 'Tonight\'s report is signed off, so shadowing can no longer change.' })
  unit.audit({ action: 'update', record: ['front-of-house.assignment', input.assignmentId], detail: { shadowConfirmed: input.confirmed } })
  if (input.confirmed && row.confirmed_at === null)
    unit.announce('front-of-house.shadow.confirmed', { assignmentId: input.assignmentId, accountId: row.account_id }, { record: ['front-of-house.assignment', input.assignmentId] })
}

/** Training's question (H1): confirmed shadowing on completed shifts of a duty, on or after a day. */
export async function shadowedShifts(accountIds: string[], dutyId: string, since: string): Promise<{ accountId: string, occurrenceId: string, on: string, confirmedBy: string }[]> {
  if (!accountIds.length) return []
  const rows = await all<{ id: string, account_id: string, on_day: string, confirmed_by: string }>(
    `SELECT a.id, a.account_id, f.operating_day AS on_day, a.shadow_confirmed_by AS confirmed_by
      FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id JOIN core_performances f ON f.id = s.performance_id
      WHERE a.account_id IN (SELECT value FROM json_each(?)) AND s.duty_id = ? AND a.shadowing = 1 AND a.shadow_confirmed_at IS NOT NULL -- exact-account: Training asks with the ids it holds, and assignments move on merge
        AND a.state IN ('checked_in', 'worked') AND f.operating_day >= ?`,
    JSON.stringify(accountIds), dutyId, since)
  return rows.map(r => ({ accountId: r.account_id, occurrenceId: r.id, on: r.on_day, confirmedBy: r.confirmed_by }))
}
