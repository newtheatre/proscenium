// Money received against an invoice out (IE-13, IE-14; rules I-20 to I-23, I-25). The payment is
// Payments' (P-A2); this module adds the allocation, raises what is allocated with the predicate on
// the statement, and closes the invoice when nothing is left, all in Payments' batch. The link stays
// until it expires, so the public page can say nothing is owed.
import { z } from 'zod'
import { createUnit, first, newId, nowMs, refuse, today, type UnitView } from '#kit'
import { cancelIntent, openIntentOf, recordReceived, type Part } from '#modules/payments'
import { formatMoney } from './money'
import { allocateGiveBack } from './give-back'
import { getInvoice, type Invoice } from './invoices'

const RECEIVABLE = { key: 'invoicing.receivable' }
const PAYABLE = { key: 'invoicing.payable' }
// Money comes in against an invoice out, or back from a supplier on their credit note (I-29).
const takesMoney = (i: Invoice) => i.state === 'open' && (i.direction === 'out' ? i.kind === 'invoice' : i.kind === 'credit_note')
const ledgerOf = (i: Pick<Invoice, 'direction'>) => i.direction === 'out' ? RECEIVABLE : PAYABLE

export const paymentFields = z.object({
  amountMinor: z.number().int().min(1),
  providerAccountId: z.string().min(1),
  receivedOn: z.iso.date(),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
}).strict()

/**
 * Records a bank transfer or cheque received (I-21); Payments settles it through this module's handler. A card
 * payment the customer started is given up first: should it land after all, it is held and given back (I-22).
 */
export async function recordPayment(unit: UnitView, by: string, invoice: Invoice, input: z.infer<typeof paymentFields>): Promise<{ intentId: string }> {
  if (!takesMoney(invoice)) refuse('invoicing.invoice.not-open', 'Only an issued invoice with something outstanding takes a payment.', { status: 409 })
  const started = await openIntentOf({ module: 'invoicing', record: invoice.id })
  if (started) {
    const giveUp = createUnit()
    await cancelIntent(giveUp.view(), started)
    await giveUp.commit()
  }
  return recordReceived(unit, { owner: { module: 'invoicing', record: invoice.id }, amountMinor: input.amountMinor, providerAccountId: input.providerAccountId, receivedOn: input.receivedOn, reference: input.reference, by })
}

/** Payments' settle: allocate the part against the invoice, refusing more than is outstanding (I-22). */
export async function settlePart(unit: UnitView, part: Part) {
  const invoice = await getInvoice(part.record)
  if (!invoice || !takesMoney(invoice)) refuse('invoicing.invoice.not-open', 'This invoice is not waiting for a payment.', { status: 409 })
  const outstanding = invoice!.totalMinor - invoice!.allocatedMinor
  const over = { code: 'invoicing.payment.over', reason: `This is ${await formatMoney(part.amountMinor, part.currency)} but only ${await formatMoney(outstanding, part.currency)} is outstanding.`, remedy: 'Record what is outstanding, and give the rest back.' }
  if (part.amountMinor > outstanding) refuse(over.code, over.reason, { status: 409, remedy: over.remedy })
  const at = nowMs()
  unit.add({
    sql: `UPDATE invoicing_invoices SET allocated_minor = allocated_minor + ?1,
      state = CASE WHEN allocated_minor + ?1 = total_minor THEN 'closed' ELSE state END, updated_at = ?2
      WHERE id = ?3 AND state = 'open' AND allocated_minor + ?1 <= total_minor`, // not-policy: numbered parameters
    params: [part.amountMinor, at, invoice!.id],
  }).expect(1, over)
  unit.add({
    sql: "INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, intent_id, on_date, by, created_at) VALUES (?, ?, 'payment', ?, ?, ?, ?, ?)",
    params: [newId('iva'), invoice!.id, part.amountMinor, part.intentId, part.receivedOn ?? await today(), null, at],
  })
  unit.audit({ action: 'update', record: ['invoicing.invoice', invoice!.id], detail: { paidMinor: part.amountMinor } })
  if (part.amountMinor === outstanding && invoice!.direction === 'out') {
    unit.announce('invoicing.invoice.paid', { invoiceId: invoice!.id, sourceModule: invoice!.sourceModule, sourceType: invoice!.sourceType, sourceId: invoice!.sourceId }, { record: ['invoicing.invoice', invoice!.id] })
  }
  return [{ account: ledgerOf(invoice!), amountMinor: -part.amountMinor }]
}

/** A refund that fits on a credit note against the invoice gives that back (IE-16), leaving the invoice settled. */
async function givenBackOnCredit(unit: UnitView, invoiceId: string, refund: { amountMinor: number, intentId: string }): Promise<boolean> {
  const note = await first<{ id: string }>("SELECT id FROM invoicing_invoices WHERE credits_id = ? AND kind = 'credit_note' AND state = 'open' AND total_minor - allocated_minor >= ? ORDER BY created_at LIMIT 1", invoiceId, refund.amountMinor)
  if (!note) return false
  await allocateGiveBack(unit, note.id, refund, { code: 'invoicing.give-back.over', reason: 'More would be given back than is left on the credit note.' })
  return true
}

/** Payments gave money back or corrected a payment: a reversal row reopens the invoice (I-25). */
export async function reversePart(unit: UnitView, part: Part, refund: { id: string, amountMinor: number }) {
  const paid = await first<{ id: string, invoiceId: string, direction: 'out' | 'in' }>("SELECT a.id, a.invoice_id AS invoiceId, i.direction FROM invoicing_allocations a JOIN invoicing_invoices i ON i.id = a.invoice_id WHERE a.intent_id = ? AND a.invoice_id = ? AND a.kind = 'payment'", part.intentId, part.record)
  if (!paid) throw new Error(`No payment allocation for intent ${part.intentId}`)
  if (paid.direction === 'out' && await givenBackOnCredit(unit, paid.invoiceId, { amountMinor: refund.amountMinor, intentId: part.intentId })) return [{ account: RECEIVABLE, amountMinor: refund.amountMinor }]
  const at = nowMs()
  unit.add({
    sql: "UPDATE invoicing_invoices SET allocated_minor = allocated_minor - ?, state = 'open', updated_at = ? WHERE id = ? AND allocated_minor >= ?",
    params: [refund.amountMinor, at, paid.invoiceId, refund.amountMinor],
  }).expect(1, { code: 'invoicing.payment.reverse-too-much', reason: 'More would be taken back than was paid against this invoice.' })
  unit.add({
    sql: "INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, reverses_id, on_date, by, created_at) VALUES (?, ?, 'reversal', ?, ?, ?, ?, ?)",
    params: [newId('iva'), paid.invoiceId, -refund.amountMinor, paid.id, await today(), null, at],
  })
  unit.audit({ action: 'update', record: ['invoicing.invoice', paid.invoiceId], detail: { reversedMinor: refund.amountMinor } })
  return [{ account: ledgerOf(paid), amountMinor: refund.amountMinor }]
}
