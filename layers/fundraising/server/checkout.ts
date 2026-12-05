// A gift at online checkout (FR-14, rules D1 to D3, D8): another module's payment offers a gift to the
// campaign named in checkout.campaign while it is open, else the default fund, never chosen for the buyer.
// Chosen, it is a pending gift on the checkout channel with its own part of the same intent, and the
// owner's confirmation carries its line in place of a thanks.
import { z } from 'zod'
import { changeSetting, first, newId, nowMs, refuse, useSetting, type UnitView } from '#kit'
import type { CheckoutContext } from '#modules/payments'
import { getCampaign, type Campaign } from './campaigns'
import { checkDeclaration, declarationFields } from './declarations'
import { defaultFund } from './funds'
import { giftAidOffer, type GiftAidOffer } from './giving'
import { say } from './say'

const POUND = 100 // not-policy: minor units in a pound
const STEPS = { 'off': 0, 'pound': POUND, 'five-pounds': 5 * POUND } as const // not-policy: what each round-up setting means

export const checkoutGift = z.object({
  amountMinor: z.number().int().min(1),
  giftAid: declarationFields.nullable().default(null),
}).strict()
type CheckoutGift = z.infer<typeof checkoutGift>

export interface CheckoutOptions { presets: number[], roundUpMinor: number | null, minMinor: number, maxMinor: number, currency: string, fund: string, giftAid: GiftAidOffer | null }

const enabled = async () => await useSetting('fundraising.checkout.enabled') === true

interface Destination { fundId: string, name: string, campaignId: string | null, productionId: string | null }

/** Where a checkout gift goes: the campaign named while it is open, otherwise the default fund. */
async function destination(): Promise<Destination | null> {
  const id = await useSetting('fundraising.checkout.campaign') as string | null
  const c = id ? await getCampaign({ id }) : null
  if (c?.state === 'open') return { fundId: c.fundId, name: c.title, campaignId: c.id, productionId: c.productionId }
  const fund = await defaultFund()
  return fund ? { fundId: fund.id, name: fund.name, campaignId: null, productionId: null } : null
}

/** What brings the amount so far to the next whole pound, or five; null when round up is off. */
export async function roundUpFor(amountMinor: number): Promise<number | null> {
  const step = STEPS[await useSetting('fundraising.checkout.round-up') as keyof typeof STEPS]
  return step ? step - (amountMinor % step) : null
}

/** The gift card's choices for a payment of this amount, or null when gifts are not offered at checkout. */
export async function checkoutOptions(amountMinor: number): Promise<CheckoutOptions | null> {
  const to = await destination()
  if (!await enabled() || !to) return null
  return {
    presets: await useSetting('fundraising.checkout.presets') as number[],
    roundUpMinor: await roundUpFor(amountMinor),
    minMinor: await useSetting('fundraising.giving.min') as number,
    maxMinor: await useSetting('fundraising.giving.max') as number,
    currency: await useSetting('core.locale.currency') as string,
    fund: to.name,
    giftAid: await giftAidOffer(),
  }
}

/** Names an open campaign to take checkout gifts, or stops it doing so; the setting audits the change. */
export async function useForCheckout(unit: UnitView, campaign: Campaign, use: boolean): Promise<void> {
  if (!use) {
    if (await useSetting('fundraising.checkout.campaign') === campaign.id) await changeSetting(unit, 'fundraising.checkout.campaign', null, { reset: true })
    return
  }
  if (campaign.state !== 'open') refuse('fundraising.checkout.campaign-closed', 'Only an open campaign can take checkout gifts.', { status: 409 }) // not-policy: HTTP status
  await changeSetting(unit, 'fundraising.checkout.campaign', campaign.id)
}

function giftOf(input: unknown): CheckoutGift | null {
  if (input === null || input === undefined) return null
  const parsed = checkoutGift.safeParse(input)
  if (!parsed.success) refuse('fundraising.checkout.bad-input', 'The gift was not filled in properly.', { status: 422 })
  return parsed.data!
}

/** D1 at checkout: within the limits, except that rounding up may come to less than the smallest gift. */
async function checked(gift: CheckoutGift, context: CheckoutContext): Promise<Destination> {
  const to = await destination()
  if (!await enabled() || !to) refuse('fundraising.checkout.off', 'Gifts are not taken at checkout here.', { status: 409, remedy: 'Remove the gift and try again.' })
  const min = await useSetting('fundraising.giving.min') as number
  if (gift.amountMinor < min && gift.amountMinor !== await roundUpFor(context.amountMinor))
    refuse('fundraising.give.too-small', 'That is less than the smallest gift we can take online.', { status: 422, fields: { amountMinor: 'fundraising.give.too-small' } })
  if (gift.amountMinor > (await useSetting('fundraising.giving.max') as number))
    refuse('fundraising.give.too-large', 'That is more than we can take online.', { status: 422, fields: { amountMinor: 'fundraising.give.too-large' }, remedy: 'Contact the theatre to give a larger amount.' })
  return to!
}

export async function checkoutSummary(input: unknown, context: CheckoutContext): Promise<{ label: string, amountMinor: number } | null> {
  const gift = giftOf(input)
  if (!gift) return null
  const to = await checked(gift, context)
  return { label: say('fundraising.words.gift-to', { name: to.name }), amountMinor: gift.amountMinor }
}

/**
 * A pending gift that rides with the owner's record, holding the buyer's Gift Aid declaration until it is
 * paid for (ruling 12). Signed out, the buyer is a guest by the address typed, whatever account it matches.
 */
export async function checkoutPrepare(unit: UnitView, input: unknown, context: CheckoutContext): Promise<{ owner: { module: string, record: string }, amountMinor: number } | null> {
  const gift = giftOf(input)
  if (!gift) return null
  const to = await checked(gift, context)
  const id = newId('gdn')
  const at = nowMs()
  const guest = context.guestEmail ? context.guestEmail.toLowerCase() : null
  const donor = { accountId: guest ? null : context.accountId, email: guest }
  if (gift.giftAid) await checkDeclaration({ donor, fields: gift.giftAid, donationId: id, method: 'online' })
  unit.add({
    sql: `INSERT INTO fundraising_donations (id, account_id, contact_email, amount_minor, currency, fund_id, campaign_id, production_id, channel, state, rode_with, gift_aid_declaring, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'checkout', 'pending', ?, ?, ?, ?)`,
    params: [id, donor.accountId, donor.email, gift.amountMinor, context.currency, to.fundId, to.campaignId, to.productionId, `${context.owner.module}:${context.owner.record}`, gift.giftAid ? JSON.stringify(gift.giftAid) : null, at, at],
  })
  unit.audit({ action: 'create', record: ['fundraising.donation', id], detail: { channel: 'checkout', amountMinor: gift.amountMinor } })
  return { owner: { module: 'fundraising', record: id }, amountMinor: gift.amountMinor }
}

export function checkoutAttach(unit: UnitView, donationId: string, intentId: string): void {
  unit.add({ sql: "UPDATE fundraising_donations SET intent_id = ? WHERE id = ? AND state = 'pending' AND channel = 'checkout' AND intent_id IS NULL", params: [intentId, donationId] })
    .expect(1, { code: 'fundraising.donation.not-waiting', reason: 'This gift is no longer waiting for this payment.' })
}

/** D8: the owner's confirmation thanks the buyer with this line. */
export async function checkoutLine(donationId: string): Promise<{ label: string, amountMinor: number } | null> {
  const row = await first<{ amount: number, fund: string }>(
    `SELECT d.amount_minor AS amount, coalesce(c.title, f.name) AS fund FROM fundraising_donations d JOIN fundraising_funds f ON f.id = d.fund_id
      LEFT JOIN fundraising_campaigns c ON c.id = d.campaign_id WHERE d.id = ? AND d.channel = 'checkout'`, donationId)
  return row ? { label: say('fundraising.words.thanks-line', { name: row.fund }), amountMinor: row.amount } : null
}
