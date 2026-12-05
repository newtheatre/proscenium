// Gifts recorded by staff (FR-16, rules M4, M6): a cheque, a bank transfer or a gift made elsewhere.
// The gift is written pending and received in the same unit by Payments' money-received service,
// which asks this module's settle handler for its entries, so the ledger's own-accounts rule holds.
import { z } from 'zod'
import { all, can, first, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { outsideAccounts, recordReceived } from '#modules/payments'
import { getCampaign } from './campaigns'
import { enterPaperWithGift, paperWithGiftFields } from './declaration-records'
import { defaultFund } from './funds'
import { giftAidOffer } from './giving'
import type { Change } from './gift-aid'
import type { DonationRow } from './receipt'

export const RECORDED_HOW = ['cheque', 'bank-transfer', 'elsewhere'] as const

export const recordFields = z.object({
  accountId: z.string().optional(),
  name: z.string().trim().max(120).optional(), // not-policy: shape bound
  organisation: z.string().trim().max(120).optional(), // not-policy: shape bound
  email: z.string().trim().email().max(254).optional(), // not-policy: the longest address the mail standards allow
  acknowledgeAs: z.string().trim().max(60).optional(), // not-policy: the column's bound
  amountMinor: z.number().int().min(1),
  fundId: z.string().optional(),
  campaignId: z.string().nullable().optional(),
  howReceived: z.enum(RECORDED_HOW),
  receivedOn: z.iso.date(),
  providerAccountId: z.string().min(1),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
  declaration: paperWithGiftFields.optional(),
}).strict()
export type RecordFields = z.infer<typeof recordFields>

// Settle reads the gift before the unit commits, so the row being recorded, and the paper form taken with it, are handed over here.
const beingRecorded = new Map<string, DonationRow & { declared?: Change }>()
export const recordedRow = (id: string) => beingRecorded.get(id)

/** What the Record a gift form offers: active funds, campaigns still taking or showing gifts, where money arrives, and to a Gift Aid officer the paper form's wording. */
const canDeclare = async (actor: Actor) => (await can(actor, 'fundraising.declaration.manage')).allowed

export async function recordOptions(actor: Actor) {
  return {
    funds: await all<{ id: string, name: string }>("SELECT id, name FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, created_at"),
    campaigns: await all<{ id: string, title: string, fund: string }>(
      "SELECT c.id, c.title, f.name AS fund FROM fundraising_campaigns c JOIN fundraising_funds f ON f.id = c.fund_id WHERE c.state IN ('open', 'closed') ORDER BY c.state = 'closed', c.opens_at DESC"),
    accounts: await outsideAccounts(),
    giftAid: await canDeclare(actor) ? await giftAidOffer() : null,
    currency: await useSetting('core.locale.currency') as string,
  }
}

async function destination(input: RecordFields): Promise<{ fundId: string, campaignId: string | null, productionId: string | null }> {
  if (input.campaignId) {
    const c = await getCampaign({ id: input.campaignId })
    if (!c || (c.state !== 'open' && c.state !== 'closed')) refuse('fundraising.record.campaign', 'That campaign is not taking gifts.', { status: 409, fields: { campaignId: 'fundraising.record.campaign' } }) // not-policy: HTTP status
    return { fundId: c!.fundId, campaignId: c!.id, productionId: c!.productionId }
  }
  const fund = input.fundId
    ? await first<{ id: string }>("SELECT id FROM fundraising_funds WHERE id = ? AND state = 'active'", input.fundId)
    : await defaultFund()
  if (!fund) refuse('fundraising.record.fund', 'That fund is not taking gifts.', { status: 409, fields: { fundId: 'fundraising.record.fund' } }) // not-policy: HTTP status
  return { fundId: fund!.id, campaignId: null, productionId: null }
}

async function donorOf(input: RecordFields): Promise<{ accountId: string | null, email: string | null }> {
  if (input.accountId) {
    const known = await first<{ id: string }>('SELECT id FROM core_accounts WHERE id = ? AND merged_into_id IS NULL AND anonymised_at IS NULL', input.accountId)
    if (!known) refuse('fundraising.record.unknown-account', 'There is no one with that account.', { status: 422, fields: { accountId: 'fundraising.record.unknown-account' } }) // not-policy: HTTP status
    return { accountId: known!.id, email: null }
  }
  if (!input.name && !input.organisation) refuse('fundraising.record.donor-needed', 'Say who gave it: a person or an organisation.', { status: 422, fields: { name: 'fundraising.record.donor-needed' } }) // not-policy: HTTP status
  return { accountId: null, email: input.email?.toLowerCase() ?? null }
}

/** Records a gift that arrived without the site, received at once on the day it arrived. */
export async function recordGift(unit: UnitView, actor: Actor, input: RecordFields): Promise<{ donationId: string }> {
  if (!actor.accountId) refuse('core.access.denied', 'Sign in to record a gift.', { status: 401 }) // not-policy: HTTP status
  const to = await destination(input)
  const donor = await donorOf(input)
  const currency = await useSetting('core.locale.currency') as string
  const id = newId('gdn')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_donations (id, account_id, contact_email, donor_name, organisation_name, amount_minor, currency, fund_id, campaign_id, production_id, channel, how_received, state, acknowledge_as, recorded_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?, 'pending', ?, ?, ?, ?)`,
    params: [id, donor.accountId, donor.email, input.name || null, input.organisation || null, input.amountMinor, currency, to.fundId, to.campaignId, to.productionId, input.howReceived, input.acknowledgeAs || null, actor.accountId, at, at],
  })
  const declared = input.declaration ? await enterPaperWithGift(unit, actor, { id, donor }, input.declaration) : undefined
  beingRecorded.set(id, { id, account_id: donor.accountId, contact_email: donor.email, amount_minor: input.amountMinor, refunded_minor: 0, currency, fund_id: to.fundId, campaign_id: to.campaignId, production_id: to.productionId, channel: 'recorded', state: 'pending', intent_id: null, reference: null, organisation: input.organisation ? 1 : 0, has_benefit: 0, gift_aid_declaring: null, declared })
  try {
    await recordReceived(unit, { owner: { module: 'fundraising', record: id }, amountMinor: input.amountMinor, providerAccountId: input.providerAccountId, receivedOn: input.receivedOn, reference: input.reference, by: actor.accountId! })
  }
  finally {
    beingRecorded.delete(id)
  }
  unit.audit({ action: 'create', record: ['fundraising.donation', id], detail: { channel: 'recorded', amountMinor: input.amountMinor } })
  return { donationId: id }
}
