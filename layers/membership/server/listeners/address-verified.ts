// MEM-19: a person verified an address, so each application of theirs waiting for one is checked
// again. One that passes goes on as a staff pass would (A1, A2); one now needing staff waits for them;
// one that still fails keeps waiting until it expires (J5).
import { all, defineListener, isRefusal, nowMs, today, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { AWAITING_ADDRESS, expiryFromNow } from '../joining'
import { activatePending } from '../memberships'
import { requireScheme } from '../schemes'
import { recordOutcome, recordPass, runVerifier, type Outcome } from '../verify'

interface Waiting { id: string, account_id: string, scheme_id: string, needs_approval: number, approved_at: number | null, needs_payment: number, paid_at: number | null, count: number | null }

export default defineListener(async (event, unit) => {
  const { accountId } = event.payload as { accountId: string, emailId: string }
  const rows = await all<Waiting>(
    `SELECT m.id, m.account_id, m.scheme_id, m.needs_approval, m.approved_at, m.needs_payment, m.paid_at, o.count
       FROM membership_memberships m LEFT JOIN membership_length_options o ON o.id = m.length_option_id
      WHERE m.state = 'pending' AND m.needs_verification = 1 AND m.verified_at IS NULL AND ${AWAITING_ADDRESS} AND m.account_id IN (${accountScopeSql('?1')})`,
    accountId,
  )
  const day = await today()
  for (const row of rows) {
    const scheme = await requireScheme(row.scheme_id)
    // Still no address that passes: the refusal is the answer, and the application keeps waiting.
    const outcome = await runVerifier(scheme, row.account_id, null, day).catch((error: unknown) => {
      if (isRefusal(error)) return null
      throw error
    })
    if (outcome) await settle(unit, row, outcome, day)
  }
})

/** Writes what checking again found: staff's turn, or the check passed and the application goes on. */
async function settle(unit: UnitView, row: Waiting, outcome: Outcome, day: string): Promise<void> {
  const at = nowMs()
  if (outcome.outcome !== 'passed') {
    // Somebody else's entry, or a name that differs: staff decide, with no clock running.
    recordOutcome(unit, row.id, outcome)
    unit.add({ sql: 'UPDATE membership_memberships SET expires_at = NULL, updated_at = ? WHERE id = ? AND state = \'pending\'', params: [at, row.id] })
    return
  }
  if (outcome.entryId) recordPass(unit, row.id, row.account_id, { entryId: outcome.entryId, endsOn: outcome.endsOn ?? null, reference: outcome.reference })
  else recordOutcome(unit, row.id, outcome)
  const unpaid = !!row.needs_payment && row.paid_at === null
  const unapproved = !!row.needs_approval && row.approved_at === null
  if (unpaid || unapproved) {
    const expiresAt = unpaid && !unapproved ? await expiryFromNow() : null
    unit.add({ sql: 'UPDATE membership_memberships SET verified_at = ?, expires_at = ?, updated_at = ? WHERE id = ? AND state = \'pending\'', params: [at, expiresAt, at, row.id] })
    unit.audit({ action: 'update', record: ['membership.membership', row.id], detail: { verified: true } })
    return
  }
  const scheme = await requireScheme(row.scheme_id)
  await activatePending(unit, { id: row.id, scheme, accountId: row.account_id, count: row.count ?? 1, startsOn: day, ...(outcome.endsOn ? { endsOn: outcome.endsOn } : {}) })
  unit.audit({ action: 'state', record: ['membership.membership', row.id], detail: { to: 'active' } })
}
