// Rule J5: an application past its expires_at becomes `expired`, and its charge is voided with any
// payment still open for it. expires_at is set only while the next step is the applicant's (a fee to
// pay), so an application waiting on staff never expires. Each goes in its own unit, so a busy day's
// unpaid applications never outgrow one.
import { all, defineTask, inOwnUnits, nowMs, type UnitView } from '#kit'
import { charger } from '../charge'
import type { MembershipCharge } from '../points/charge'

// An application approved, paid or withdrawn since it was read is left alone, its charge with it.
const MOVED = { code: 'membership.application.moved', reason: 'The application changed before it could expire.' }

/** J5 for one application, in the caller's unit: expired only while still pending past its time. */
export async function expireApplication(unit: UnitView, id: string, at: number, fees: MembershipCharge | null): Promise<void> {
  unit.add({
    sql: "UPDATE membership_memberships SET state = 'expired', updated_at = ?1 WHERE id = ?2 AND state = 'pending' AND expires_at IS NOT NULL AND expires_at < ?1",
    params: [at, id],
  }).expect(1, MOVED)
  await fees?.void(unit, id)
}

export default defineTask(async () => {
  const at = nowMs()
  const due = await all<{ id: string }>("SELECT id FROM membership_memberships WHERE state = 'pending' AND expires_at IS NOT NULL AND expires_at < ?", at)
  if (!due.length) return
  const fees = await charger()
  await inOwnUnits(due, (unit, { id }) => expireApplication(unit, id, at, fees), { event: 'membership.expiry-failed', what: 'application' })
})
