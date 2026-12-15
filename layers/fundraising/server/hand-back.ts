// Handing back a recorded gift (FR-18 for money not paid through the site): it goes back the way it
// came, recorded through Payments' disbursement, which credits the bank and takes the fund's entries here.
import { z } from 'zod'
import { first, nowMs, refuse, type UnitView } from '#kit'
import { recordDisbursement, type DisbursementPart, type OwnerEntry } from '#modules/payments'
import type { giftFor } from './corrections'
import { fundAccount } from './receipt'

export const handBackFields = z.object({
  amountMinor: z.number().int().min(1),
  method: z.enum(['bank-transfer', 'cheque']),
  paidOn: z.iso.date(),
  reference: z.string().trim().max(40).optional(), // not-policy: Payments' reference bound
}).strict()

type Gift = Awaited<ReturnType<typeof giftFor>>
const TOO_MUCH = { code: 'fundraising.refund.too-much', reason: 'More would be refunded than was given.' }

/** Records money handed back on a recorded gift; a gift paid through the site is refunded instead. */
export async function handBack(unit: UnitView, gift: Gift, input: z.infer<typeof handBackFields>): Promise<string> {
  if (gift.state !== 'received') refuse('fundraising.donation.not-received', 'Only a received gift can be put right.', { status: 409 }) // not-policy: HTTP status
  if (gift.partId || gift.intentId) refuse('fundraising.hand-back.paid-here', 'This gift was paid through the site, so refund it instead.', { status: 409 }) // not-policy: HTTP status
  if (input.amountMinor > gift.amountMinor - gift.refundedMinor) refuse(TOO_MUCH.code, 'That is more than is left of this gift.', { status: 422, fields: { amountMinor: TOO_MUCH.code } }) // not-policy: HTTP status
  return recordDisbursement(unit, {
    owner: { module: 'fundraising', record: gift.id },
    amountMinor: input.amountMinor,
    method: input.method,
    paidOn: input.paidOn,
    reference: input.reference || null,
    payeeId: null,
  })
}

/** Takes money given back off a received gift, refunded once nothing is left; online refunds use it too. */
export function takeBack(unit: UnitView, gift: { id: string, refundedMinor: number, fundId: string, productionId: string | null }, amountMinor: number): OwnerEntry[] {
  unit.add({
    sql: `UPDATE fundraising_donations SET refunded_minor = refunded_minor + ?,
      state = CASE WHEN refunded_minor + ? >= amount_minor THEN 'refunded' ELSE state END,
      sds_status = CASE WHEN sds_status = 'eligible' THEN 'excluded' ELSE sds_status END, updated_at = ?
      WHERE id = ? AND state = 'received' AND refunded_minor + ? <= amount_minor`,
    params: [amountMinor, amountMinor, nowMs(), gift.id, amountMinor],
  }).expect(1, TOO_MUCH)
  unit.announce('fundraising.donation.refunded', { donationId: gift.id, refundedMinor: gift.refundedMinor + amountMinor }, { record: ['fundraising.donation', gift.id] })
  return [{ account: fundAccount(gift.fundId), amountMinor, productionId: gift.productionId }]
}

async function handedBackGift(part: DisbursementPart) {
  const gift = await first<{ id: string, refundedMinor: number, fundId: string, productionId: string | null }>(
    'SELECT id, refunded_minor AS refundedMinor, fund_id AS fundId, production_id AS productionId FROM fundraising_donations WHERE id = ? AND part_id IS NULL', part.ownerRecord)
  return gift ?? refuse('core.not-found', 'There is no recorded gift with that reference.', { status: 404 }) // not-policy: HTTP status
}

/** Payments paid the money out: the gift's share comes off and its fund is debited. */
export async function handedBack(unit: UnitView, part: DisbursementPart): Promise<OwnerEntry[]> {
  return takeBack(unit, await handedBackGift(part), part.amountMinor)
}

/** A hand-back recorded by mistake was reversed: the gift is received again for that much. */
export async function handBackReversed(unit: UnitView, part: DisbursementPart): Promise<void> {
  const gift = await handedBackGift(part)
  unit.add({
    sql: "UPDATE fundraising_donations SET refunded_minor = refunded_minor - ?, state = 'received', updated_at = ? WHERE id = ? AND refunded_minor >= ?",
    params: [part.amountMinor, nowMs(), gift.id, part.amountMinor],
  }).expect(1, { code: 'fundraising.donation.changed', reason: 'This gift changed while the hand-back was being reversed.' })
  unit.audit({ action: 'state', record: ['fundraising.donation', gift.id], detail: { to: 'hand-back-reversed', amountMinor: part.amountMinor } })
}
