// Giving online (FR-07, rules D1, D4, D5, K3): the Give page's choices, a gift started as a pending
// donation with a payment of its own, and the thanks page opened by the link the browser keeps. The
// link is a token handed out once; only its keyed hash is stored (Foundations, T1 to T5).
import { z } from 'zod'
import { all, first, linkTokens, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { collect, intentStatus, methodsFor, refreshIntent, startAttempt, type StartResult } from '#modules/payments'
import { getCampaign } from './campaigns'
import { canAddGiftAid, checkDeclaration, declarationFields, declarationWording, declareForGift, giftByHash } from './declarations'
import { defaultFund } from './funds'

export const giveFields = z.object({
  amountMinor: z.number().int().min(1),
  fundId: z.string().optional(),
  campaignId: z.string().optional(),
  name: z.string().trim().max(120).optional(), // not-policy: shape bound
  email: z.string().trim().email().max(254).optional(), // not-policy: the longest address the mail standards allow
  acknowledgeAs: z.string().trim().max(60).optional(), // not-policy: the column's bound
  message: z.string().trim().max(500).optional(), // not-policy: the column's bound
  showAmount: z.boolean().optional(),
  // FR-20: unticked unless the donor adds Gift Aid.
  giftAid: declarationFields.optional(),
}).strict()
export type GiveFields = z.infer<typeof giveFields>

export interface OfferedFund { id: string, name: string, purpose: string | null, isDefault: boolean }
export interface GiveCampaign { id: string, slug: string, title: string, open: boolean, fund: { id: string, name: string }, listAmounts: 'none' | 'band' | 'exact', listNames: boolean }
export interface GiveOptions { presets: number[], minMinor: number, maxMinor: number, currency: string, online: boolean, funds: OfferedFund[], campaign: GiveCampaign | null, giftAid: GiftAidOffer | null }
export interface GiftAidOffer { version: number, charity: string, ratePercent: number }

// A fund takes gifts on the Give page when it is offered or the default, or when a public campaign's
// page (open or closed) points donors to it.
const GIVABLE = `state = 'active' AND (offered = 1 OR is_default = 1 OR EXISTS (SELECT 1 FROM fundraising_campaigns c
  WHERE c.fund_id = fundraising_funds.id AND c.state IN ('open', 'closed')))`

/** The funds a donor may choose outside a campaign, the default first; with `also`, that fund too if it takes gifts. */
export async function offeredFunds(also?: string): Promise<OfferedFund[]> {
  const funds = await all<{ id: string, name: string, purpose: string | null, isDefault: number }>(
    `SELECT id, name, purpose, is_default AS isDefault FROM fundraising_funds
      WHERE state = 'active' AND (offered = 1 OR is_default = 1) OR (id = ? AND ${GIVABLE}) ORDER BY is_default DESC, sort, name`, also ?? '')
  return funds.map(f => ({ ...f, isDefault: !!f.isDefault }))
}

async function campaignOption(slug: string | undefined): Promise<GiveCampaign | null> {
  const c = slug ? await getCampaign({ slug }) : null
  if (!c || (c.state !== 'open' && c.state !== 'closed')) return null
  return { id: c.id, slug: c.slug, title: c.title, open: c.state === 'open', fund: { id: c.fundId, name: c.fund }, listAmounts: c.listAmounts, listNames: c.listNames }
}

export async function giveOptions(campaignSlug?: string, fundId?: string): Promise<GiveOptions> {
  return {
    presets: await useSetting('fundraising.giving.presets') as number[],
    minMinor: await useSetting('fundraising.giving.min') as number,
    maxMinor: await useSetting('fundraising.giving.max') as number,
    currency: await useSetting('core.locale.currency') as string,
    online: (await methodsFor('online')).length > 0,
    funds: await offeredFunds(fundId),
    campaign: await campaignOption(campaignSlug),
    giftAid: await giftAidOffer(),
  }
}

/** The Gift Aid box's wording version and what Gift Aid adds, while Gift Aid is on. */
export async function giftAidOffer(): Promise<GiftAidOffer | null> {
  const wording = await declarationWording()
  return wording ? { ...wording, ratePercent: await useSetting('fundraising.gift-aid.rate-percent') as number } : null
}

async function checkAmount(amountMinor: number) {
  const min = await useSetting('fundraising.giving.min') as number
  const max = await useSetting('fundraising.giving.max') as number
  if (amountMinor < min) refuse('fundraising.give.too-small', 'That is less than the smallest gift we can take online.', { status: 422, fields: { amountMinor: 'fundraising.give.too-small' } })
  if (amountMinor > max) refuse('fundraising.give.too-large', 'That is more than we can take online.', { status: 422, fields: { amountMinor: 'fundraising.give.too-large' }, remedy: 'Contact the theatre to give a larger amount.' })
}

/** D4: a campaign's gift goes to its fund; otherwise the fund the donor chose, or the default. */
async function destinationFor(input: GiveFields): Promise<{ fundId: string, campaignId: string | null, productionId: string | null, showAmount: boolean }> {
  if (!input.campaignId) return { fundId: await fundFor(input.fundId), campaignId: null, productionId: null, showAmount: false }
  const c = await getCampaign({ id: input.campaignId })
  if (!c || c.state !== 'open') refuse('fundraising.give.campaign-closed', 'This campaign is not taking gifts.', { status: 409, fields: { campaignId: 'fundraising.give.campaign-closed' }, remedy: 'Give to the theatre from the Give page.' })
  // K3: the amount shows beside a name only where the campaign shows amounts and a name was given.
  const showAmount = !!input.showAmount && c!.listNames && c!.listAmounts !== 'none' && !!input.acknowledgeAs
  return { fundId: c!.fundId, campaignId: c!.id, productionId: c!.productionId, showAmount }
}

async function fundFor(fundId: string | undefined): Promise<string> {
  if (!fundId) return (await defaultFund() ?? refuse('fundraising.fund.none', 'Giving is not set up here yet.', { status: 409 })).id
  const fund = await first<{ id: string }>(`SELECT id FROM fundraising_funds WHERE id = ? AND ${GIVABLE}`, fundId)
  if (!fund) refuse('fundraising.give.fund-closed', 'That fund is not taking gifts.', { status: 409, fields: { fundId: 'fundraising.give.fund-closed' } })
  return fund!.id
}

/** D5: a signed-in donor is the subject; a guest gives an email for the thanks. */
function donorOf(actor: Actor, input: GiveFields): { accountId: string | null, email: string | null } {
  if (actor.accountId) return { accountId: actor.accountId, email: null }
  if (!input.email) refuse('fundraising.give.email-needed', 'Give your email address so we can thank you.', { status: 422, fields: { email: 'fundraising.give.email-needed' } })
  return { accountId: null, email: input.email!.toLowerCase() }
}

/** A pending gift with its own payment, and the link to its thanks page. */
export async function startGift(unit: UnitView, actor: Actor, input: GiveFields): Promise<{ token: string, amountMinor: number, currency: string }> {
  await checkAmount(input.amountMinor)
  const to = await destinationFor(input)
  const donor = donorOf(actor, input)
  const currency = await useSetting('core.locale.currency') as string
  const id = newId('gdn')
  // Ruling 12: checked now, made only once the gift is received.
  if (input.giftAid) await checkDeclaration({ donor, fields: input.giftAid, donationId: id, method: 'online' })
  const { token, hash } = await linkTokens.issue()
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_donations (id, account_id, contact_email, donor_name, amount_minor, currency, fund_id, campaign_id, production_id, channel, state, acknowledge_as, show_amount, message, link_hash, gift_aid_declaring, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', 'pending', ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, donor.accountId, donor.email, input.name || null, input.amountMinor, currency, to.fundId, to.campaignId, to.productionId, input.acknowledgeAs || null, to.showAmount ? 1 : 0, input.message || null, hash, input.giftAid ? JSON.stringify(input.giftAid) : null, at, at],
  })
  const expiresAt = at + (await useSetting('fundraising.giving.pay-within') as number) * 1000 // not-policy: seconds to milliseconds
  const { intentId, partIds } = await collect(unit, { parts: [{ owner: { module: 'fundraising', record: id }, amountMinor: input.amountMinor }], currency, expiresAt })
  unit.add({ sql: 'UPDATE fundraising_donations SET intent_id = ?, part_id = ? WHERE id = ?', params: [intentId, partIds[0], id] }).expect(1)
  unit.audit({ action: 'create', record: ['fundraising.donation', id], detail: { channel: 'online', amountMinor: input.amountMinor } })
  return { token, amountMinor: input.amountMinor, currency }
}

interface Linked { id: string, state: string, intentId: string | null }

async function linked(token: string): Promise<Linked> {
  const row = await first<Linked>('SELECT id, state, intent_id AS intentId FROM fundraising_donations WHERE link_hash = ?', await linkTokens.hash(token))
  return row ?? refuse('fundraising.give.not-found', 'This link does not open a gift.', { status: 404 })
}

/** Starts the gift's payment with the first online method, while it is still waiting for it. */
export async function payGift(token: string, origin: string): Promise<StartResult> {
  const gift = await linked(token)
  if (gift.state !== 'pending' || !gift.intentId || (await intentStatus(gift.intentId))?.state !== 'open')
    refuse('fundraising.give.not-waiting', 'This gift is no longer waiting for a payment.', { status: 409, remedy: 'Start again from the Give page.' })
  const offers = await methodsFor('online')
  if (!offers.length) refuse('fundraising.give.no-method', 'Online payment is not set up here.', { status: 409, remedy: 'Contact the theatre to give.' })
  return startAttempt(gift.intentId!, { method: offers[0]!.method, providerAccountId: offers[0]!.providerAccountId, origin })
}

/** Back from paying: asks the provider now rather than waiting for its webhook. */
export async function checkGift(token: string): Promise<void> {
  const gift = await linked(token)
  if (gift.state === 'pending' && gift.intentId) await refreshIntent(gift.intentId)
}

export interface Thanks { state: 'pending' | 'received' | 'abandoned' | 'refunded', reference: string | null, amountMinor: number, currency: string, fund: string, fundId: string, campaignSlug: string | null, receivedOn: string | null, giftAid: string, addGiftAid: GiftAidOffer | null }

/** P4: what the thanks page shows; nothing about the donor beyond what they gave, and Gift Aid's offer (G6). */
export async function thanksFor(token: string): Promise<Thanks> {
  const gift = await linked(token)
  const row = (await first<Omit<Thanks, 'addGiftAid'> & { reason: string | null }>(
    `SELECT d.state, d.reference, d.amount_minor AS amountMinor, d.currency, f.name AS fund, f.id AS fundId, c.slug AS campaignSlug,
       d.received_on AS receivedOn, d.gift_aid AS giftAid, d.gift_aid_reason AS reason
       FROM fundraising_donations d JOIN fundraising_funds f ON f.id = d.fund_id LEFT JOIN fundraising_campaigns c ON c.id = d.campaign_id WHERE d.id = ?`, gift.id))!
  const { reason, ...thanks } = row
  return { ...thanks, addGiftAid: canAddGiftAid({ gift_aid: row.giftAid, gift_aid_reason: reason }) ? await giftAidOffer() : null }
}

/** G6 from the thanks page: the donor adds Gift Aid to the gift the link opens. */
export async function addGiftAidByThanks(unit: UnitView, token: string, fields: z.infer<typeof declarationFields>): Promise<void> {
  const gift = await giftByHash('link_hash', await linkTokens.hash(token))
  if (!gift) refuse('fundraising.give.not-found', 'This link does not open a gift.', { status: 404 }) // not-policy: HTTP status
  await declareForGift(unit, gift!, fields)
}
