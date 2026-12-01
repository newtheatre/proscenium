// Shared checks for writing an active membership straight away: staff adding a member (G1 to G4)
// and joining a free scheme with nothing to check (J2, MEM-11); and writing an application that
// waits for its fee (P1).
import { first, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { requireCharger } from './charge'
import { writePending } from './memberships'
import type { ChargeQuote } from './points/charge'
import { lengthOptions, type LengthOption, type Scheme } from './schemes'

/** The length a membership is for: the one chosen, or the only one offered. Null for an indefinite scheme. */
export async function chooseLength(scheme: Scheme, lengthOptionId: string | null | undefined, allowWithdrawn = false, firstIfNone = false): Promise<LengthOption | null> {
  if (scheme.lengthRule === 'indefinite') return null
  const options = (await lengthOptions([scheme.id])).get(scheme.id)!.filter(o => allowWithdrawn || o.state === 'offered')
  if (lengthOptionId) {
    const option = options.find(o => o.id === lengthOptionId)
    if (!option) refuse('membership.option.unknown', 'That length is not offered on this scheme.', { status: 422, fields: { lengthOptionId: 'membership.option.unknown' } })
    return option!
  }
  if (options.length === 1) return options[0]!
  // A scheme whose list sets the end date asks for no length (D9); an entry without one takes the first.
  if (firstIfNone && options.length) return options[0]!
  refuse('membership.option.choose', 'Choose how long the membership is for.', { status: 422, fields: { lengthOptionId: 'membership.option.choose' } })
}

/** The reason a check gives while it waits for the applicant to verify an address it would pass with (MEM-19). */
export const NEEDS_ADDRESS = 'needs-address'
/** Whether the unchecked application `m` waits for its applicant's address: it did, and has not been sent to staff since. */
export const AWAITING_ADDRESS = `(EXISTS (SELECT 1 FROM membership_verifications aw WHERE aw.membership_id = m.id AND aw.reason = '${NEEDS_ADDRESS}')
  AND NOT EXISTS (SELECT 1 FROM membership_verifications sw WHERE sw.membership_id = m.id AND sw.outcome = 'needs-staff'))`

/** An open application by this person for this scheme, and what it waits on: a check, the form's decision, or its fee. */
export async function pendingOf(accountId: string, schemeId: string): Promise<{ id: string, waiting: 'staff-check' | typeof NEEDS_ADDRESS | 'approval' | 'payment' } | null> {
  const row = await first<{ id: string, waiting_on_check: number, address: number, waiting_on_approval: number }>(`SELECT m.id, (m.needs_verification = 1 AND m.verified_at IS NULL) AS waiting_on_check, ${AWAITING_ADDRESS} AS address, (m.needs_approval = 1 AND m.approved_at IS NULL) AS waiting_on_approval FROM membership_memberships m WHERE m.scheme_id = ?1 AND m.state = 'pending' AND m.account_id IN (${accountScopeSql('?2')})`, schemeId, accountId)
  if (!row) return null
  return { id: row.id, waiting: row.waiting_on_check ? (row.address ? NEEDS_ADDRESS : 'staff-check') : row.waiting_on_approval ? 'approval' : 'payment' }
}

/** When an application whose next step is the applicant's expires (J5), from now. */
export async function expiryFromNow(): Promise<number> {
  return nowMs() + (await useSetting('membership.applications.expire-after') as number) * 1000 // not-policy: seconds to milliseconds
}

/**
 * An application for a scheme that requires payment (P1, J1): pending, with its charge for the price
 * in force today added to the same unit. One whose check has passed waits only for the fee, and
 * expires if it is not paid in time (J5); one waiting on staff is charged now and paid once they pass
 * it (A2), and does not expire while it waits.
 */
export async function writePaying(unit: UnitView, input: { scheme: Scheme, accountId: string, lengthOptionId: string | null, renewsId?: string | null, verified: boolean, awaitingAddress?: boolean, approving?: boolean, responseId?: string | null, day: string, promoCode?: string | null }): Promise<{ membershipId: string, quote: ChargeQuote }> {
  const fees = await requireCharger()
  // The clock runs only while the next step is the applicant's (J5): not while staff check or approve it.
  const expiresAt = (input.verified || input.awaitingAddress) && !input.approving ? await expiryFromNow() : null
  const membershipId = writePending(unit, { scheme: input.scheme, accountId: input.accountId, lengthOptionId: input.lengthOptionId, renewsId: input.renewsId, verified: input.verified, approving: input.approving, responseId: input.responseId, paying: true, expiresAt })
  const quote = await fees.open(unit, { membershipId, schemeId: input.scheme.id, lengthOptionId: input.lengthOptionId, kind: input.renewsId ? 'renew' : 'join', on: input.day, accountId: input.accountId, promoCode: input.promoCode })
  return { membershipId, quote }
}
