// Putting a gift right (FR-18, FR-19; rules D6, D7). A refund is Payments' to approve: Fundraising
// only asks for one of the gift's own part. A correction moves a received gift to another fund or
// campaign: a Finance transfer moves what is left of it between the funds' accounts, and the row
// follows, both in one unit. Leaving a restricted fund must be confirmed, since it may break the
// restriction.
import { z } from 'zod'
import { first, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { postEntries } from '#modules/finance'
import { intentStatus, requestRefund } from '#modules/payments'
import { getCampaign } from './campaigns'
import { getFund } from './funds'
import { fundAccount } from './receipt'

export const CORRECTION_REASONS = ['entered-in-error', 'donor-asked', 'campaign-ended'] as const

export const correction = z.object({
  campaignId: z.string().nullable(),
  fundId: z.string().optional(),
  reason: z.enum(CORRECTION_REASONS),
  confirmRestricted: z.boolean().optional(),
}).strict()
export type Correction = z.infer<typeof correction>

interface Gift { id: string, state: string, amountMinor: number, refundedMinor: number, currency: string, fundId: string, campaignId: string | null, productionId: string | null, partId: string | null, intentId: string | null }

const NOT_RECEIVED = { code: 'fundraising.donation.not-received', reason: 'Only a received gift can be put right.' }

export async function giftFor(id: string): Promise<Gift> {
  const gift = await first<Gift>(
    `SELECT id, state, amount_minor AS amountMinor, refunded_minor AS refundedMinor, currency, fund_id AS fundId, campaign_id AS campaignId,
       production_id AS productionId, part_id AS partId, intent_id AS intentId FROM fundraising_donations WHERE id = ?`, id)
  return gift ?? refuse('core.not-found', 'There is no gift with that reference.', { status: 404 }) // not-policy: HTTP status
}

/** The payment part that paid a gift: kept for an online gift, found on the sale for one at the till or checkout. */
async function paidPart(gift: Gift): Promise<string | null> {
  if (gift.partId || !gift.intentId) return gift.partId
  const parts = (await intentStatus(gift.intentId))?.parts ?? []
  return parts.find(p => p.owner.module === 'fundraising' && p.owner.record === gift.id)?.id ?? null
}

/** D6: asks Payments to refund some or all of what is left of an online gift. */
export async function askRefund(unit: UnitView, actor: Actor, gift: Gift, amountMinor: number): Promise<{ refundId: string, state: 'requested' | 'approved' }> {
  if (gift.state !== 'received') refuse(NOT_RECEIVED.code, NOT_RECEIVED.reason, { status: 409 }) // not-policy: HTTP status
  const partId = await paidPart(gift)
  if (!partId) refuse('fundraising.refund.not-paid-here', 'This gift was not paid through the site, so hand it back the way it came.', { status: 409 }) // not-policy: HTTP status
  if (amountMinor > gift.amountMinor - gift.refundedMinor) refuse('fundraising.refund.too-much', 'That is more than is left of this gift.', { status: 422, fields: { amountMinor: 'fundraising.refund.too-much' } }) // not-policy: HTTP status
  const asked = await requestRefund(unit, { partId: partId!, amountMinor, requestedBy: actor.accountId ?? null })
  unit.audit({ action: 'state', record: ['fundraising.donation', gift.id], detail: { to: 'refund-requested', refundId: asked.refundId, amountMinor } })
  return asked
}

interface Destination { fundId: string, campaignId: string | null, productionId: string | null }

async function destination(gift: Gift, input: Correction): Promise<Destination> {
  if (input.campaignId) {
    const c = await getCampaign({ id: input.campaignId })
    if (!c || c.state === 'draft' || c.state === 'archived') refuse('fundraising.correct.campaign', 'Choose a campaign that is open or closed.', { status: 409, fields: { campaignId: 'fundraising.correct.campaign' } }) // not-policy: HTTP status
    return { fundId: c!.fundId, campaignId: c!.id, productionId: c!.productionId }
  }
  const fund = await getFund(input.fundId)
  if (!fund || fund.state !== 'active') refuse('fundraising.correct.fund', 'Choose an active fund.', { status: 409, fields: { fundId: 'fundraising.correct.fund' } }) // not-policy: HTTP status
  // Leaving a campaign keeps the show the gift came through only if it stays in that fund.
  return { fundId: fund!.id, campaignId: null, productionId: fund!.id === gift.fundId && !gift.campaignId ? gift.productionId : null }
}

/** D7: moves a received gift to another fund or campaign, and its money with it. */
export async function correctGift(unit: UnitView, actor: Actor, gift: Gift, input: Correction): Promise<void> {
  if (gift.state !== 'received') refuse(NOT_RECEIVED.code, NOT_RECEIVED.reason, { status: 409 }) // not-policy: HTTP status
  const to = await destination(gift, input)
  if (to.fundId === gift.fundId && to.campaignId === gift.campaignId) refuse('fundraising.correct.same', 'The gift is already there.', { status: 409 }) // not-policy: HTTP status
  const from = await getFund(gift.fundId)
  if (to.fundId !== gift.fundId && from?.restricted && !input.confirmRestricted)
    refuse('fundraising.correct.restricted', `This gift was given to the restricted ${from.name}; moving it may break that restriction.`, { status: 409, fields: { confirmRestricted: 'fundraising.correct.restricted' }, remedy: 'Confirm that the move is allowed.' }) // not-policy: HTTP status
  const at = nowMs()
  unit.add({
    sql: `UPDATE fundraising_donations SET fund_id = ?, campaign_id = ?, production_id = ?, updated_at = ?
      WHERE id = ? AND state = 'received' AND fund_id = ? AND campaign_id IS ? AND refunded_minor = ?`,
    params: [to.fundId, to.campaignId, to.productionId, at, gift.id, gift.fundId, gift.campaignId, gift.refundedMinor],
  }).expect(1, { code: 'fundraising.donation.changed', reason: 'This gift changed while you were putting it right.' })
  const left = gift.amountMinor - gift.refundedMinor
  if (to.fundId !== gift.fundId && left > 0) {
    await postEntries(unit, {
      key: `fundraising:donation:${gift.id}:correct:${at}`,
      source: { module: 'fundraising', type: 'donation', id: gift.id },
      kind: 'transfer',
      currency: gift.currency,
      postedBy: actor.accountId ?? null,
      entries: [
        { account: fundAccount(gift.fundId), amountMinor: left, productionId: gift.productionId },
        { account: fundAccount(to.fundId), amountMinor: -left, productionId: to.productionId },
      ],
    })
  }
  unit.audit({ action: 'update', record: ['fundraising.donation', gift.id], detail: { fundId: to.fundId, campaignId: to.campaignId, reason: input.reason, wasFundId: gift.fundId, wasCampaignId: gift.campaignId } })
}
