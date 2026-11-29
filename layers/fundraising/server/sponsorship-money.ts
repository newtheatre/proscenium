// A sponsorship's money (FR-32, S3): with Invoices on, its invoice is drafted from these lines and
// issue credits sponsorship income; without it, a payment is recorded into the bank through Payments.
import { z } from 'zod'
import { first, isEnabled, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { recordReceived, type OwnerEntry, type Part } from '#modules/payments'
import { requireSponsorship, type Sponsorship } from './sponsorships'
import { amountWords } from './words'

export const SPONSORSHIP_INCOME = { key: 'fundraising.sponsorship-income' }
export const isSponsorship = (record: string) => record.startsWith('gsp_')
const INVOICED = ['agreed', 'active', 'ended']

export const sponsorshipPaymentFields = z.object({
  receivedMinor: z.number().int().min(1),
  receivedOn: z.iso.date(),
  providerAccountId: z.string().min(1),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
}).strict()

interface Owned { id: string, state: string, sponsorName: string, amountMinor: number, startsOn: string, endsOn: string, productionId: string | null, coversName: string | null }
const owned = (id: string) => first<Owned>(`SELECT s.id, s.state, s.sponsor_name AS sponsorName, s.amount_minor AS amountMinor, s.starts_on AS startsOn, s.ends_on AS endsOn,
  s.production_id AS productionId, coalesce(p.title, se.name) AS coversName FROM fundraising_sponsorships s
  LEFT JOIN core_productions p ON p.id = s.production_id LEFT JOIN core_seasons se ON se.id = s.season_id WHERE s.id = ?`, id)

/** invoicing.line-owner: one line for the agreed amount, made out to the sponsor (S3). */
export async function sponsorshipLines(sourceType: string, id: string) {
  const s = sourceType === 'sponsorship' ? await owned(id) : null
  if (!s || !INVOICED.includes(s.state) || !s.amountMinor) return null
  const what = s.coversName ? `Sponsorship of ${s.coversName}` : 'Sponsorship'
  return {
    counterparty: { module: 'fundraising', id: s.id },
    direction: 'out' as const,
    lines: [{ key: 'sponsorship', description: `${what}, ${s.startsOn} to ${s.endsOn}`, quantityMilli: 1000, unitMinor: s.amountMinor, productionId: s.productionId }], // not-policy: one of it
  }
}

/** I-36: the line's net to sponsorship income, with the production it covers. */
export async function sponsorshipEntries(posting: { sourceId: string, netMinor: number, action: 'issue' | 'credit' }) {
  const s = await owned(posting.sourceId)
  return [{ account: SPONSORSHIP_INCOME, amountMinor: posting.action === 'issue' ? -posting.netMinor : posting.netMinor, productionId: s?.productionId ?? null }]
}

/** M4, without Invoices: a payment raises what was received, never beyond the agreed amount. */
export async function recordSponsorshipPayment(unit: UnitView, actor: Actor, s: Sponsorship, input: z.infer<typeof sponsorshipPaymentFields>): Promise<void> {
  if (await isEnabled('invoicing')) refuse('fundraising.sponsorship.by-invoice', 'This sponsorship is paid against its invoice.', { status: 409, remedy: 'Record the payment on the invoice.' })
  if (!INVOICED.includes(s.state)) refuse('fundraising.sponsorship.not-agreed', 'Only an agreed sponsorship takes payments.', { status: 409 })
  const total = s.receivedMinor + input.receivedMinor
  if (total > s.amountMinor) {
    const [agreed, received] = [await amountWords(s.amountMinor, s.currency), await amountWords(total, s.currency)]
    refuse('fundraising.sponsorship.over-amount', `The sponsorship is for ${agreed} and this would make ${received} received.`, { status: 409, detail: { agreed, received }, fields: { receivedMinor: 'fundraising.sponsorship.over-amount' } })
  }
  unit.add({
    sql: 'UPDATE fundraising_sponsorships SET received_minor = received_minor + ?, updated_at = ? WHERE id = ? AND received_minor = ?',
    params: [input.receivedMinor, nowMs(), s.id, s.receivedMinor],
  }).expect(1, { code: 'fundraising.sponsorship.changed', reason: 'This sponsorship changed while you were looking at it.' })
  await recordReceived(unit, { owner: { module: 'fundraising', record: s.id }, amountMinor: input.receivedMinor, providerAccountId: input.providerAccountId, receivedOn: input.receivedOn, reference: input.reference, by: actor.accountId! })
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id], detail: { receivedMinor: input.receivedMinor } })
}

/** Payments' settle for a sponsor's payment by bank: sponsorship income, with the production. */
export async function sponsorshipSettled(_unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const s = await requireSponsorship(part.record)
  return [{ account: SPONSORSHIP_INCOME, amountMinor: -part.amountMinor, productionId: s.productionId }]
}

/** I-39, heard from Invoices: issue links the invoice, payment in full marks the amount received, a credit note unlinks it. */
export function invoiceMoved(unit: UnitView, id: string, moved: { invoiceId: string, step: 'issued' | 'paid' | 'credited' }): void {
  const SETS = { issued: 'invoice_id = ?1', paid: 'received_minor = amount_minor', credited: 'invoice_id = NULL' }
  unit.add({ sql: `UPDATE fundraising_sponsorships SET ${SETS[moved.step]}, updated_at = ?2 WHERE id = ?3`, params: [moved.invoiceId, nowMs(), id] }) // not-policy: numbered parameters
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', id], detail: { invoice: moved.step, invoiceId: moved.invoiceId } })
}
