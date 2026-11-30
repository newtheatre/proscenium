// Paying a bill (IE-22, IE-23; rules I-30, I-40): the payment out is Payments' disbursement (P-A1),
// which credits the bank, petty cash or what the parent body holds; this module allocates it against
// the bill's gross, debits Creditors and closes the bill when nothing is left, all in Payments' batch.
import { z } from 'zod'
import { first, newId, nowMs, refuse, today, useSetting, type UnitView } from '#kit'
import { DISBURSEMENT_METHODS, payeeFor, recordDisbursement, type DisbursementMethod, type DisbursementPart } from '#modules/payments'
import { formatMoney } from './money'
import { getBill } from './bills'
import type { Invoice } from './invoices'

const PAYABLE = { key: 'invoicing.payable' }

export const billPaymentFields = z.object({
  amountMinor: z.number().int().min(1),
  method: z.enum(DISBURSEMENT_METHODS as [DisbursementMethod, ...DisbursementMethod[]]),
  paidOn: z.iso.date(),
  reference: z.string().trim().max(40).nullable().optional(), // not-policy: Payments' bound on a reference
}).strict()

/** The supplier a bill pays, as Payments knows a payee: null for a supplier typed in by name. */
export const supplierOf = (bill: Pick<Invoice, 'partyModule' | 'partyId'>) => bill.partyModule && bill.partyId ? { module: bill.partyModule, id: bill.partyId } : null

/** The ways a bill is paid, the parent body first where the theatre's books go to one (IE-23). */
export async function payMethods(): Promise<DisbursementMethod[]> {
  const union = await useSetting('invoicing.exports.starter') === 'union'
  return union ? ['parent-body', ...DISBURSEMENT_METHODS.filter(m => m !== 'parent-body')] : [...DISBURSEMENT_METHODS]
}

/** Records a payment made against an approved bill (IE-22), to the supplier's bank details when they are on file. */
export async function payBill(unit: UnitView, bill: Invoice, input: z.infer<typeof billPaymentFields>): Promise<string> {
  if (bill.state !== 'open') refuse('invoicing.bill.not-open', 'Only an approved bill with something still owed can be paid.', { status: 409 })
  const supplier = supplierOf(bill)
  const payee = supplier ? await payeeFor(supplier) : null
  return recordDisbursement(unit, {
    owner: { module: 'invoicing', record: bill.id },
    amountMinor: input.amountMinor,
    method: input.method,
    paidOn: input.paidOn,
    reference: input.reference || null,
    payeeId: payee?.held ? payee.id : null,
  })
}

/** Payments' settle: allocate the part against the bill, refusing more than is owed (I-30). */
export async function settleBill(unit: UnitView, part: DisbursementPart) {
  const bill = await getBill(part.ownerRecord)
  if (!bill || bill.kind !== 'invoice' || bill.state !== 'open') refuse('invoicing.bill.not-open', 'This bill is not waiting to be paid.', { status: 409 })
  const owed = bill!.totalMinor - bill!.allocatedMinor
  const over = { code: 'invoicing.bill.over', reason: `This is ${await formatMoney(part.amountMinor, part.currency)} but only ${await formatMoney(owed, part.currency)} is owed.`, remedy: 'Record what is owed.' }
  if (part.amountMinor > owed) refuse(over.code, over.reason, { status: 409, remedy: over.remedy })
  const at = nowMs()
  unit.add({
    sql: `UPDATE invoicing_invoices SET allocated_minor = allocated_minor + ?1,
      state = CASE WHEN allocated_minor + ?1 = total_minor THEN 'closed' ELSE state END, updated_at = ?2
      WHERE id = ?3 AND direction = 'in' AND state = 'open' AND allocated_minor + ?1 <= total_minor`, // not-policy: numbered parameters
    params: [part.amountMinor, at, bill!.id],
  }).expect(1, over)
  unit.add({
    sql: "INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, disbursement_id, on_date, by, created_at) VALUES (?, ?, 'payment', ?, ?, ?, ?, ?)",
    params: [newId('iva'), bill!.id, part.amountMinor, part.disbursementId, await today(), null, at],
  })
  unit.audit({ action: 'update', record: ['invoicing.invoice', bill!.id], detail: { paidMinor: part.amountMinor, method: part.method } })
  if (part.amountMinor === owed) unit.announce('invoicing.invoice.paid', { invoiceId: bill!.id, sourceModule: bill!.sourceModule, sourceType: bill!.sourceType, sourceId: bill!.sourceId }, { record: ['invoicing.invoice', bill!.id] })
  return [{ account: PAYABLE, amountMinor: part.amountMinor }]
}

/** Payments reversed a payment recorded by mistake: a reversal row reopens the bill. */
export async function reverseBill(unit: UnitView, part: DisbursementPart): Promise<void> {
  const paid = await first<{ id: string, invoiceId: string }>("SELECT id, invoice_id AS invoiceId FROM invoicing_allocations WHERE disbursement_id = ? AND kind = 'payment'", part.disbursementId)
  if (!paid) throw new Error(`No payment allocation for disbursement ${part.disbursementId}`)
  const at = nowMs()
  unit.add({
    sql: "UPDATE invoicing_invoices SET allocated_minor = allocated_minor - ?, state = 'open', updated_at = ? WHERE id = ? AND allocated_minor >= ?",
    params: [part.amountMinor, at, paid.invoiceId, part.amountMinor],
  }).expect(1, { code: 'invoicing.bill.reverse-too-much', reason: 'More would be taken back than was paid against this bill.' })
  unit.add({
    sql: "INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, reverses_id, on_date, by, created_at) VALUES (?, ?, 'reversal', ?, ?, ?, ?, ?)",
    params: [newId('iva'), paid.invoiceId, -part.amountMinor, paid.id, await today(), null, at],
  })
  unit.audit({ action: 'update', record: ['invoicing.invoice', paid.invoiceId], detail: { reversedMinor: part.amountMinor } })
}
