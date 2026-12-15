// A gift received (rule D8, M1): the donation takes its reference and date in Payments' batch, the
// money goes to its fund's donations account, and the donor is thanked once, after the commit.
import { first, localDate, nowMs, refuse, type UnitView } from '#kit'
import { notify, notifyAddress } from '#modules/core'
import type { OwnerEntry, Part } from '#modules/payments'
import { declareOnReceipt, giftAidWorth, settleGiftAid } from './declarations'
import { recordedRow } from './recording'
import { settleSmallGift } from './small-gifts'
import { wordsFor } from './words'

export interface DonationRow { id: string, account_id: string | null, contact_email: string | null, amount_minor: number, refunded_minor: number, currency: string, fund_id: string, campaign_id: string | null, production_id: string | null, channel: string, state: string, intent_id: string | null, reference: string | null, organisation: number, has_benefit: number, gift_aid_declaring: string | null }

// The next reference in turn: G-1001, then G-1002. The batch's unique index refuses a clash.
export const NEXT_REFERENCE = "'G-' || (SELECT coalesce(max(CAST(substr(reference, 3) AS INTEGER)), 1000) + 1 FROM fundraising_donations WHERE reference IS NOT NULL)" // not-policy: the prefix's length and the first number

const NOT_WAITING = { code: 'fundraising.donation.not-waiting', reason: 'This gift is no longer waiting for this payment.' }

export const donationFor = (part: Part) => first<DonationRow>(
  `SELECT id, account_id, contact_email, amount_minor, refunded_minor, currency, fund_id, campaign_id, production_id, channel, state, intent_id, reference,
    (company_id IS NOT NULL OR organisation_name IS NOT NULL) AS organisation, has_benefit, gift_aid_declaring FROM fundraising_donations WHERE id = ?`, part.record)

export const fundAccount = (fundId: string) => ({ key: 'fundraising.donations', scope: fundId })

// D8, G6: the thanks says what Gift Aid adds, or carries the link to add it. A checkout gift is
// thanked in the booking's confirmation instead, by the line the checkout extra gives.
async function thank(unit: UnitView, gift: DonationRow, receivedOn: string, giftAid: { status: string, link: string | null }): Promise<void> {
  if (gift.channel === 'checkout') return
  const fund = await first<{ name: string }>('SELECT name FROM fundraising_funds WHERE id = ?', gift.fund_id)
  const words = { ...await wordsFor(gift.amount_minor, gift.currency, receivedOn), fund: fund?.name ?? '' }
  const variables: Record<string, string> = { ...words }
  if (giftAid.link || giftAid.status === 'eligible') variables.worth = await giftAidWorth(gift.amount_minor, gift.currency)
  if (giftAid.link) variables.link = giftAid.link
  const type = giftAid.link ? 'fundraising.donation-thanks-add-gift-aid' : giftAid.status === 'eligible' ? 'fundraising.donation-thanks-gift-aid' : 'fundraising.donation-thanks'
  const record = ['fundraising.donation', gift.id] as const
  if (gift.account_id) await notify(unit, type, { to: gift.account_id, variables, dedupeKey: gift.id, subject: record })
  else if (gift.contact_email) await notifyAddress(unit, type, { address: gift.contact_email, variables, dedupeKey: gift.id, record })
}

/** Payments' settle: the pending gift is received, its reference the next in turn. A gift being recorded has no intent of its own. */
export async function receive(unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const recorded = recordedRow(part.record)
  const gift = recorded ?? await donationFor(part)
  if (!gift || gift.state !== 'pending' || gift.intent_id !== (recorded ? null : part.intentId) || gift.amount_minor !== part.amountMinor)
    refuse(NOT_WAITING.code, NOT_WAITING.reason, { status: 409 })
  const receivedOn = recorded && part.receivedOn ? part.receivedOn : await localDate()
  unit.add({
    sql: `UPDATE fundraising_donations SET state = 'received', received_on = ?, updated_at = ?, gift_aid_declaring = NULL,
      reference = ${NEXT_REFERENCE}
      WHERE id = ? AND state = 'pending' AND ${recorded ? "intent_id IS NULL AND channel = 'recorded'" : 'intent_id = ?'}`,
    params: [receivedOn, nowMs(), gift!.id, ...(recorded ? [] : [part.intentId])],
  }).expect(1, NOT_WAITING)
  unit.announce('fundraising.donation.received', {
    donationId: gift!.id, fundId: gift!.fund_id, campaignId: gift!.campaign_id, productionId: gift!.production_id,
    amountMinor: gift!.amount_minor, channel: gift!.channel,
  }, { record: ['fundraising.donation', gift!.id] })
  const declared = recorded?.declared ?? await declareOnReceipt(unit, gift!)
  const giftAid = await settleGiftAid(unit, { ...gift!, received_on: receivedOn, gift_aid: 'none', gift_aid_reason: null }, receivedOn, declared)
  await settleSmallGift(unit, gift!, part, giftAid.covered)
  await thank(unit, gift!, receivedOn, giftAid)
  return [{ account: fundAccount(gift!.fund_id), amountMinor: -part.amountMinor, productionId: gift!.production_id }]
}
