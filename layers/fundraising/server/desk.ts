// Gifts at the till (FR-15, D1 panel, rules D3 and D5): the Donation panel names an amount, a fund and
// perhaps the donor's email. Preparing it makes a pending gift with the till channel; Payments' settle
// receives it as any other gift, and the thanks with the Add Gift Aid link goes to the email given.
import { z } from 'zod'
import { newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import type { DeskContext } from '#modules/payments'
import { offeredFunds, type OfferedFund } from './giving'
import { defaultFund } from './funds'
import { say } from './say'

const input = z.object({
  amountMinor: z.number().int().min(1),
  fundId: z.string().min(1).max(64).nullable(), // not-policy: shape bound
  email: z.email().max(254).nullable(), // not-policy: the longest address the mail standards allow
}).strict()
type DeskGift = z.infer<typeof input>

export interface DeskOptions { presets: number[], maxMinor: number, currency: string, funds: OfferedFund[] }

async function refuseOff(): Promise<void> {
  if (await useSetting('fundraising.desk.enabled') === false) refuse('fundraising.desk.off', 'Gifts are not taken at the till here.', { status: 409 })
}

/** What the panel offers: the Give page's amounts and the funds a donor may choose, the default first. */
export async function deskOptions(): Promise<DeskOptions> {
  await refuseOff()
  return {
    presets: await useSetting('fundraising.giving.presets') as number[],
    maxMinor: await useSetting('fundraising.giving.max') as number,
    currency: await useSetting('core.locale.currency') as string,
    funds: await offeredFunds(),
  }
}

function panelInput(value: unknown): DeskGift {
  const parsed = input.safeParse(value)
  if (!parsed.success) refuse('fundraising.desk.bad-input', 'The Donation panel was not filled in properly.', { status: 422 })
  return parsed.data!
}

/** D1 and D4 at the till: within the largest gift, to an active fund that takes gifts. */
async function checked(gift: DeskGift): Promise<{ fundId: string, fund: string }> {
  await refuseOff()
  if (gift.amountMinor > (await useSetting('fundraising.giving.max') as number))
    refuse('fundraising.give.too-large', 'That is more than one gift can be at the till.', { status: 422, remedy: 'Record a large gift as a gift by cheque or transfer.' })
  const fund = gift.fundId
    ? (await offeredFunds(gift.fundId)).find(f => f.id === gift.fundId)
    : await defaultFund().then(f => f && { id: f.id, name: f.name })
  if (!fund) refuse('fundraising.give.fund-closed', 'That fund is not taking gifts.', { status: 409 })
  return { fundId: fund!.id, fund: fund!.name }
}

/** The panel's line, for the till to show. Reads only. */
export async function deskSummary(context: Pick<DeskContext, 'input'>): Promise<{ lines: { label: string, amountMinor: number }[], amountMinor: number }> {
  const gift = panelInput(context.input)
  const { fund } = await checked(gift)
  return { lines: [{ label: say('fundraising.words.gift-to', { name: fund }), amountMinor: gift.amountMinor }], amountMinor: gift.amountMinor }
}

/** A pending gift through the till channel; Payments' settle receives it. */
export async function deskPrepare(unit: UnitView, context: DeskContext): Promise<{ owner: { module: string, record: string }, amountMinor: number }> {
  const gift = panelInput(context.input)
  await requireAbility(useContext().actor, 'fundraising.donation.take')
  const { fundId } = await checked(gift)
  const id = newId('gdn')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_donations (id, contact_email, amount_minor, currency, fund_id, channel, state, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'till', 'pending', ?, ?)`,
    params: [id, gift.email?.trim().toLowerCase() || null, gift.amountMinor, await useSetting('core.locale.currency') as string, fundId, at, at],
  })
  unit.audit({ action: 'create', record: ['fundraising.donation', id], detail: { channel: 'till', amountMinor: gift.amountMinor } })
  return { owner: { module: 'fundraising', record: id }, amountMinor: gift.amountMinor }
}

/** Puts the till's payment on the gift, so settling knows it. */
export function deskAttach(unit: UnitView, donationId: string, intentId: string): void {
  unit.add({ sql: "UPDATE fundraising_donations SET intent_id = ? WHERE id = ? AND state = 'pending' AND channel = 'till' AND intent_id IS NULL", params: [intentId, donationId] })
    .expect(1, { code: 'fundraising.donation.not-waiting', reason: 'This gift is no longer waiting for this payment.' })
}
