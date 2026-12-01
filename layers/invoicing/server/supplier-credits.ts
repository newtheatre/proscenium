// Credit notes from suppliers (IE-15; rules I-10, I-27 to I-29, I-44): logged against an approved bill
// for any of its lines, whole or in part, with the supplier's own number and date, then approved by
// someone other than whoever logged it. Approval reverses the bill's posting for what is credited and
// allocates it against the bill up to what is owed; any rest is money the supplier owes back,
// received like a payment against an invoice.
import { z } from 'zod'
import { can, first, newId, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import { postEntries, type EntryInput } from '#modules/finance'
import { allocate, checkedCredit, creditable, creditLines, creditNotesOf, insertCredit } from './credits'
import { getBill, requireSecondPerson } from './bills'
import { linesOf, type Invoice, type Worked } from './invoices'
import { formatMoney } from './money'

const changed = { code: 'invoicing.bill.changed', reason: 'Someone else changed this credit note a moment ago.', remedy: 'Reload it and try again.' }

export const supplierCreditFields = z.object({
  lines: z.array(z.object({ lineId: z.string().min(1), netMinor: z.number().int().min(1) }).strict()).min(1).max(200), // not-policy: lines one bill holds
  number: z.string().trim().min(1).max(40), // not-policy: a supplier's document number
  issueOn: z.iso.date(),
  expectedTotalMinor: z.number().int().min(1),
}).strict()

/** Logs a supplier's credit note against an approved bill, waiting for approval (IE-15). */
export async function logSupplierCredit(unit: UnitView, actor: Actor, bill: Invoice, input: z.infer<typeof supplierCreditFields>): Promise<{ creditNoteId: string, number: string }> {
  if (bill.direction !== 'in' || bill.kind !== 'invoice' || (bill.state !== 'open' && bill.state !== 'closed'))
    refuse('invoicing.credit.not-approved', 'Only an approved bill can be credited.', { status: 409 })
  if (bill.sourceModule) refuse('invoicing.credit.owned', `This bill was raised by ${bill.sourceModule}, which keeps its lines (I-04).`, { status: 409, remedy: `Correct the record in ${bill.sourceModule}.` })
  if (input.issueOn > await today()) refuse('invoicing.credit.future', 'A credit note is logged once it has arrived, so its date cannot be after today.', { status: 422, fields: { issueOn: 'invoicing.credit.future' } })
  const twice = await first<{ id: string }>("SELECT id FROM invoicing_invoices WHERE direction = 'in' AND kind = 'credit_note' AND credits_id = ? AND number = ?", bill.id, input.number)
  if (twice) refuse('invoicing.credit.duplicate', `The supplier's credit note ${input.number} is already logged against this bill.`, { status: 409, fields: { number: 'invoicing.credit.duplicate' } })
  const worked = await creditLines(bill, input.lines)
  const { over } = await checkedCredit(bill, worked, input.expectedTotalMinor, 'bill')
  const id = newId('ivc')
  const at = nowMs()
  insertCredit(unit, bill, { id, direction: 'in', seriesId: null, number: input.number, issueOn: input.issueOn, worked, allocated: 0, by: actor.accountId ?? null, at }, over)
  unit.add({ sql: "UPDATE invoicing_invoices SET state = 'submitted' WHERE id = ? AND state = 'draft'", params: [id] }).expect(1)
  unit.audit({ action: 'create', record: ['invoicing.invoice', id], detail: { kind: 'credit_note', creditsId: bill.id, totalMinor: worked.netMinor + worked.taxMinor } })
  return { creditNoteId: id, number: input.number }
}

/** The reverse of a bill's approval (I-44): Dr Creditors, Cr each line's account its net with its code and VAT, Cr input VAT. */
function supplierCreditEntries(worked: Worked, total: number): EntryInput[] {
  const entries: EntryInput[] = [{ account: { key: 'invoicing.payable' }, amountMinor: total }]
  for (const line of worked.lines) if (line.netMinor) entries.push({ account: line.accountId!, amountMinor: -line.netMinor, taxCode: line.taxCode, taxMinor: -line.taxMinor, productionId: line.productionId, budgetLineId: line.budgetLineId })
  if (worked.taxMinor) entries.push({ account: { key: 'finance.vat-input' }, amountMinor: -worked.taxMinor, forModule: 'finance' })
  return entries
}

/** Approves a supplier's credit note and posts it, once; never by whoever logged it (I-10). */
export async function approveSupplierCredit(unit: UnitView, actor: Actor, note: Invoice, input: { version: number, expectedTotalMinor: number }): Promise<void> {
  if (note.state !== 'submitted') refuse('invoicing.bill.not-submitted', 'Only a credit note waiting for approval can be approved.', { status: 409 })
  await requireSecondPerson(actor, note)
  if (input.expectedTotalMinor !== note.totalMinor)
    refuse('invoicing.bill.total-differs', `The total shown was ${await formatMoney(input.expectedTotalMinor, note.currency)} but the credit note comes to ${await formatMoney(note.totalMinor, note.currency)}.`, { status: 409, remedy: 'Reload it and check the total.' })
  const bill = (await getBill(note.creditsId!))!
  const worked: Worked = { lines: await linesOf(note.id), netMinor: note.netMinor, taxMinor: note.taxMinor }
  const at = nowMs()
  const postingId = await postEntries(unit, {
    key: `invoicing:credit-note:${note.id}:approve`,
    source: { module: 'invoicing', type: 'invoicing.invoice', id: note.id },
    kind: 'transfer',
    purpose: 'credit_note',
    currency: note.currency,
    postedBy: actor.accountId ?? undefined,
    occurredAt: at,
    entries: supplierCreditEntries(worked, note.totalMinor),
  })
  const allocated = bill.state === 'open' ? Math.min(note.totalMinor, bill.totalMinor - bill.allocatedMinor) : 0
  unit.add({
    sql: `UPDATE invoicing_invoices SET state = CASE WHEN ?1 = total_minor THEN 'closed' ELSE 'open' END, allocated_minor = ?1, posting_id = ?2, issued_by = ?3, issued_at = ?4,
      version = version + 1, updated_at = ?4 WHERE id = ?5 AND state = 'submitted' AND version = ?6 AND total_minor = ?7`, // not-policy: numbered parameters
    params: [allocated, postingId, actor.accountId ?? null, at, note.id, input.version, input.expectedTotalMinor],
  }).expect(1, changed)
  if (allocated) allocate(unit, bill, { kind: 'credit', amountMinor: allocated, creditNoteId: note.id, on: await today(), at, by: actor.accountId ?? null })
  unit.audit({ action: 'state', record: ['invoicing.invoice', note.id], detail: { from: 'submitted', to: allocated === note.totalMinor ? 'closed' : 'open', totalMinor: note.totalMinor } })
  unit.announce('invoicing.bill.approved', { invoiceId: note.id, totalMinor: note.totalMinor }, { record: ['invoicing.invoice', note.id] })
}

/** Discards a supplier's credit note still waiting for approval: logged in error, or not accepted. */
export function discardSupplierCredit(unit: UnitView, note: Invoice, version: number): void {
  if (note.state !== 'submitted') refuse('invoicing.bill.submitted', 'Only a credit note waiting for approval can be discarded.', { status: 409 })
  unit.add({ sql: "DELETE FROM invoicing_lines WHERE invoice_id IN (SELECT id FROM invoicing_invoices WHERE id = ? AND kind = 'credit_note' AND state = 'submitted' AND version = ?)", params: [note.id, version] })
  unit.add({ sql: "DELETE FROM invoicing_invoices WHERE id = ? AND direction = 'in' AND kind = 'credit_note' AND state = 'submitted' AND version = ?", params: [note.id, version] }).expect(1, changed)
  unit.audit({ action: 'delete', record: ['invoicing.invoice', note.id] })
}

/** What the viewer may do about credit notes on a bill, or on a supplier's credit note, and the notes either side. */
export async function supplierCreditPowers(actor: Actor, bill: Invoice) {
  const approved = bill.kind === 'invoice' && (bill.state === 'open' || bill.state === 'closed')
  const note = bill.kind === 'credit_note'
  const left = approved ? await creditable(bill) : 0
  const logs = (await can(actor, 'invoicing.bill.log')).allowed
  return {
    creditableMinor: left,
    canCredit: approved && left > 0 && logs,
    canDiscard: note && bill.state === 'submitted' && logs,
    canReceive: note && bill.state === 'open' && (await can(actor, 'invoicing.payment.record')).allowed,
    ...(await creditNotesOf(bill)),
  }
}
