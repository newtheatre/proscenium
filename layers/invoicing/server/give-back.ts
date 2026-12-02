// Giving back what is left on a credit note out (IE-16, rule I-29): a refund of the card payment the
// invoice was paid with, through Payments' refunds, or money paid out through Payments' disbursement.
// Either way Debtors is debited and the credit note closes when nothing is left to give back.
import { z } from 'zod'
import { can, first, newId, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import { intentStatus, payeeFor, paymentsOf, recordDisbursement, requestRefund, type DisbursementPart } from '#modules/payments'
import { billPaymentFields, payMethods, supplierOf } from './bill-payments'
import { getInvoice, type Invoice } from './invoices'
import { formatMoney } from './money'

const RECEIVABLE = { key: 'invoicing.receivable' }
const WAITING = ['requested', 'approved', 'sent']

export const refundFields = z.object({ partId: z.string().min(1), amountMinor: z.number().int().min(1) }).strict()
// Paid back as a bill is paid: how much, how, the day and the bank's reference.
export const paidBackFields = billPaymentFields

const givesBack = (i: Invoice) => i.direction === 'out' && i.kind === 'credit_note' && i.state === 'open'

/** The card payments of the invoice credited that still have something to refund, and refunds not yet done. */
async function cardPayments(note: Invoice) {
  const { payments, refunds } = await paymentsOf('invoicing', [note.creditsId!])
  const waiting = refunds.filter(r => WAITING.includes(r.state)).reduce((n, r) => n + r.amountMinor, 0)
  const cards = []
  for (const p of payments.filter(p => p.channel === 'online' && p.amountMinor > p.refundedMinor)) {
    const part = (await intentStatus(p.intentId))?.parts.find(x => x.owner.module === 'invoicing' && x.owner.record === note.creditsId)
    if (part) cards.push({ partId: part.id, refundableMinor: part.amountMinor - part.refundedMinor, at: p.at })
  }
  return { cards, waitingMinor: waiting }
}

/** Money received on the invoice credited, less what was taken back and what its credit notes gave back (ruling 3). */
async function receivedLeft(invoiceId: string): Promise<number> {
  const row = await first<{ n: number }>(`SELECT coalesce(sum(a.amount_minor), 0) - (SELECT coalesce(sum(g.amount_minor), 0) FROM invoicing_allocations g
      WHERE g.invoice_id IN (SELECT n.id FROM invoicing_invoices n WHERE n.credits_id = ?1 AND n.kind = 'credit_note') AND g.kind IN ('payment', 'reversal')) AS n
    FROM invoicing_allocations a WHERE a.invoice_id = ?1 AND (a.kind = 'payment'
      OR (a.kind = 'reversal' AND EXISTS (SELECT 1 FROM invoicing_allocations p WHERE p.id = a.reverses_id AND p.kind = 'payment')))`, invoiceId) // not-policy: numbered parameters
  return row?.n ?? 0
}

/** What is left to give back, never more than was received, less refunds asked for and not yet done. */
async function leftOn(note: Invoice): Promise<{ left: number, cards: Awaited<ReturnType<typeof cardPayments>>['cards'] }> {
  const { cards, waitingMinor } = await cardPayments(note)
  return { left: Math.min(note.totalMinor - note.allocatedMinor, await receivedLeft(note.creditsId!)) - waitingMinor, cards }
}

async function refuseOver(note: Invoice, amountMinor: number, left: number): Promise<void> {
  if (amountMinor > left) refuse('invoicing.give-back.over', `Only ${await formatMoney(Math.max(left, 0), note.currency)} is left to give back.`, { status: 409, remedy: 'Give back less.' })
}

async function checkedLeft(note: Invoice, amountMinor: number) {
  if (!givesBack(note)) refuse('invoicing.give-back.none', 'There is nothing to give back on this credit note.', { status: 409 })
  const { left, cards } = await leftOn(note)
  await refuseOver(note, amountMinor, left)
  return cards
}

/** Asks Payments to refund the card payment the credited invoice was paid with (IE-16). */
export async function refundCard(unit: UnitView, actor: Actor, note: Invoice, input: z.infer<typeof refundFields>): Promise<{ refundId: string, state: 'requested' | 'approved' }> {
  const cards = await checkedLeft(note, input.amountMinor)
  if (!cards.some(c => c.partId === input.partId)) refuse('invoicing.give-back.no-card', 'That card payment cannot be refunded.', { status: 422 })
  return requestRefund(unit, { partId: input.partId, amountMinor: input.amountMinor, requestedBy: actor.accountId ?? null })
}

/** Records money paid back on a credit note through Payments' disbursement (IE-16). */
export async function payBack(unit: UnitView, note: Invoice, input: z.infer<typeof paidBackFields>): Promise<string> {
  await checkedLeft(note, input.amountMinor)
  const party = supplierOf(note)
  const payee = party ? await payeeFor(party) : null
  return recordDisbursement(unit, {
    owner: { module: 'invoicing', record: note.id },
    amountMinor: input.amountMinor,
    method: input.method,
    paidOn: input.paidOn,
    reference: input.reference || null,
    payeeId: payee?.held ? payee.id : null,
  })
}

/** What a credit note's screen offers for giving money back, or null when there is nothing to give back. */
export async function giveBackChoices(actor: Actor, note: Invoice) {
  if (!givesBack(note)) return null
  const on = { type: 'invoicing.invoice', id: note.id }
  const [refund, paid] = await Promise.all([can(actor, 'invoicing.payment.record', on), can(actor, 'payments.disbursement.record', on)])
  if (!refund.allowed && !paid.allowed) return null
  const { left, cards } = await leftOn(note)
  const party = supplierOf(note)
  const payee = paid.allowed && party ? await payeeFor(party) : null
  return {
    leftMinor: Math.max(left, 0),
    cards: refund.allowed ? cards : [],
    methods: paid.allowed ? await payMethods() : [],
    payee: payee && { held: payee.held, initial: payee.initial, lastDigits: payee.lastDigits },
  }
}

/** Payments paid money out on a credit note: allocate it, closing the note when nothing is left (I-29). */
export async function settleGiveBack(unit: UnitView, part: DisbursementPart) {
  const note = await getInvoice(part.ownerRecord)
  if (!note || !givesBack(note)) refuse('invoicing.give-back.none', 'There is nothing to give back on this credit note.', { status: 409 })
  const over = { code: 'invoicing.give-back.over', reason: `Only ${await formatMoney(note!.totalMinor - note!.allocatedMinor, part.currency)} is left to give back.`, remedy: 'Give back less.' }
  allocateGiveBack(unit, note!.id, { amountMinor: part.amountMinor, disbursementId: part.disbursementId, onDate: part.paidOn }, over)
  return [{ account: RECEIVABLE, amountMinor: part.amountMinor }]
}

/** Raises what a credit note has given back, predicated on what is left, and records the allocation. */
export async function allocateGiveBack(unit: UnitView, noteId: string, a: { amountMinor: number, disbursementId?: string, intentId?: string, onDate?: string }, over: { code: string, reason: string, remedy?: string }) {
  const at = nowMs()
  unit.add({
    sql: `UPDATE invoicing_invoices SET allocated_minor = allocated_minor + ?1,
      state = CASE WHEN allocated_minor + ?1 = total_minor THEN 'closed' ELSE state END, updated_at = ?2
      WHERE id = ?3 AND kind = 'credit_note' AND state = 'open' AND allocated_minor + ?1 <= total_minor`, // not-policy: numbered parameters
    params: [a.amountMinor, at, noteId],
  }).expect(1, over)
  unit.add({
    sql: "INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, disbursement_id, intent_id, on_date, by, created_at) VALUES (?, ?, 'payment', ?, ?, ?, ?, ?, ?)",
    params: [newId('iva'), noteId, a.amountMinor, a.disbursementId ?? null, a.intentId ?? null, a.onDate ?? await today(), null, at],
  })
  unit.audit({ action: 'update', record: ['invoicing.invoice', noteId], detail: { givenBackMinor: a.amountMinor } })
}
