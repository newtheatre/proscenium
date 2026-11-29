// Money from a funder against an award (FR-50, GR5, M7): Payments' bank receipt service posts the bank
// side and Fundraising credits the fund's grant income, with the production. Never a donation.
import { z } from 'zod'
import { refuse, nowMs, type Actor, type UnitView } from '#kit'
import { recordReceived, type OwnerEntry, type Part } from '#modules/payments'
import { requireGrant, type Grant } from './grants'
import { amountWords } from './words'

export const grantPaymentFields = z.object({
  receivedMinor: z.number().int().min(1),
  receivedOn: z.iso.date(),
  providerAccountId: z.string().min(1),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
  reason: z.string().trim().max(500).nullable(), // not-policy: shape bound
  confirm: z.boolean(),
}).strict()

export const grantIncome = (fundId: string) => ({ key: 'fundraising.grant-income', scope: fundId })
export const isGrant = (record: string) => record.startsWith('gga_')

async function checkOver(g: Grant, input: z.infer<typeof grantPaymentFields>): Promise<void> {
  const total = g.receivedMinor + input.receivedMinor
  if (total <= (g.awardedMinor ?? 0)) return
  if (!input.confirm) {
    const [awarded, received] = [await amountWords(g.awardedMinor ?? 0, g.currency), await amountWords(total, g.currency)]
    refuse('fundraising.grant.over-award', `The award was ${awarded} and this would make ${received} received. Confirm it, with the reason.`, { status: 409, detail: { awarded, received } })
  }
  if (!input.reason) refuse('fundraising.grant.over-reason', 'Say why more than the award was received.', { status: 422, fields: { reason: 'fundraising.grant.over-reason' } })
}

/** GR5: a payment raises what was received and is recorded into the bank through Payments. */
export async function recordGrantPayment(unit: UnitView, actor: Actor, g: Grant, input: z.infer<typeof grantPaymentFields>): Promise<void> {
  if (g.state !== 'awarded') refuse('fundraising.grant.not-awarded', 'Only an awarded application takes payments.', { status: 409 })
  await checkOver(g, input)
  unit.add({
    sql: "UPDATE fundraising_grant_applications SET received_minor = received_minor + ?, updated_at = ? WHERE id = ? AND state = 'awarded' AND received_minor = ?",
    params: [input.receivedMinor, nowMs(), g.id, g.receivedMinor],
  }).expect(1, { code: 'fundraising.grant.changed', reason: 'This application changed while you were looking at it.' })
  await recordReceived(unit, { owner: { module: 'fundraising', record: g.id }, amountMinor: input.receivedMinor, providerAccountId: input.providerAccountId, receivedOn: input.receivedOn, reference: input.reference, by: actor.accountId! })
  unit.audit({ action: 'update', record: ['fundraising.grant', g.id], detail: { receivedMinor: input.receivedMinor, over: input.confirm } })
}

/** Payments' settle for a funder's payment: M7, the fund's grant income, carrying the production. */
export async function grantSettled(_unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const g = await requireGrant(part.record)
  return [{ account: grantIncome(g.fundId), amountMinor: -part.amountMinor, productionId: g.productionId }]
}
