// Bills in (IE-19, IE-20; rules I-07, I-10, I-11, I-43, I-44): a supplier's invoice logged with its
// file, submitted, then approved by someone other than whoever logged it, which posts it once: Dr each
// line's expense account its net with its VAT code, Dr Finance's input VAT the VAT, Cr Creditors the
// gross. An approver may send it back with a note instead.
import { and, count, eq, sql } from 'drizzle-orm'
import { can, first, isEnabled, newId, nowMs, refuse, useDb, useSetting, type Actor, type ListRead, type UnitView } from '#kit'
import { accountScopeSql, inAccountScope } from '#kit/accounts'
import { attachFile, holdersOf, notify } from '#modules/core'
import { listTaxCodes, postEntries, type EntryInput } from '#modules/finance'
import { billFields, type BillInput } from '../shared/invoices'
import { COLUMNS, dueFrom, lineRules, linesOf, partyOf, workedOf, workLine, writeLines, type Invoice, type Worked } from './invoices'
import { checkCoding, fulfilRequests } from './cost-coding'
import { expenseAccounts } from './expense-accounts'
import { formatMoney } from './money'
import { invoices as invoicesTable } from './db/schema'
import { ownerEntries, refuseWithdrawn } from './owners'

export const BILL_FILE_SLOT = 'invoicing.bill-file'
const changed = { code: 'invoicing.bill.changed', reason: 'Someone else changed this bill a moment ago.', remedy: 'Reload it and try again.' }

export async function getBill(id: string | undefined): Promise<Invoice | null> {
  if (!id) return null
  return first<Invoice>(`SELECT ${COLUMNS} FROM invoicing_invoices i WHERE i.id = ? AND i.direction = 'in'`, id)
}

export async function requireBill(id: string | undefined): Promise<Invoice> {
  const bill = await getBill(id)
  if (!bill) refuse('core.not-found', 'There is no such bill.', { status: 404 })
  return bill!
}

/** What a bill may be coded with: any module's active expense accounts and, while VAT-registered, the codes with their rates. */
export async function billChoices() {
  const registered = await useSetting('finance.tax.registered') === true
  return {
    accounts: await expenseAccounts(),
    registered,
    taxCodes: registered ? (await listTaxCodes({ activeOnly: true })).filter(c => c.code !== 'none').map(c => ({ code: c.code, label: c.label, rateBp: c.rateBasisPoints })) : [],
    defaultTaxCode: registered ? await useSetting('finance.tax.default-code') as string : 'none',
    companies: await isEnabled('companies'),
  }
}

/** Each line's net, and its VAT as typed (I-43): the code's worked figure when none was typed. */
async function workBill(input: BillInput, partyTaxCode: string | null): Promise<Worked> {
  const rules = lineRules(await billChoices(), partyTaxCode, 'Choose one of the expense accounts bills post to.')
  return workedOf(input.lines.map((line, position) => {
    const worked = workLine(rules, line, position)
    const taxMinor = rules.registered ? (line.taxMinor ?? worked.taxMinor) : 0
    if (worked.taxCode === 'none' && taxMinor) refuse('invoicing.bill.vat-without-code', 'A line with VAT needs a VAT rate.', { status: 422, fields: { [`lines.${position}.taxMinor`]: 'invoicing.bill.vat-without-code' } }) // not-policy: HTTP status
    return { ...worked, taxMinor }
  }))
}

async function workCoded(input: BillInput, partyTaxCode: string | null): Promise<Worked> {
  const worked = await workBill(input, partyTaxCode)
  await checkCoding(worked.lines)
  return worked
}

const partyInput = (input: BillInput) => ({ party: input.party, billToName: input.billToName, billToAddress: '', billToEmail: null })

/** Logs a bill as a draft (IE-19). */
export async function createBill(unit: UnitView, actor: Actor, raw: BillInput): Promise<string> {
  const input = billFields.parse(raw)
  const party = await partyOf(partyInput(input))
  const worked = await workCoded(input, party.taxCode)
  await refuseDuplicate(party, input.supplierNumber || null, null)
  const id = newId('ivc')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO invoicing_invoices (id, direction, kind, party_module, party_id, party_account_id, bill_to_name, tax_number, number, issue_on, due_on, currency,
      net_minor, tax_minor, total_minor, state, internal_note, reminders_on, created_by, created_at, updated_at)
      VALUES (?, 'in', 'invoice', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, 0, ?, ?, ?)`,
    params: [id, party.module, party.id, party.accountId, party.name, input.taxNumber, input.supplierNumber || null, input.issueOn ?? null, input.dueOn ?? null,
      await useSetting('core.locale.currency'), worked.netMinor, worked.taxMinor, worked.netMinor + worked.taxMinor, input.internalNote, actor.accountId ?? null, at, at],
  })
  writeLines(unit, id, worked)
  unit.audit({ action: 'create', record: ['invoicing.invoice', id], detail: { direction: 'in', totalMinor: worked.netMinor + worked.taxMinor } })
  return id
}

/** Rewrites a draft bill whole. */
export async function updateBill(unit: UnitView, bill: Invoice, raw: BillInput & { version: number }): Promise<void> {
  if (bill.state !== 'draft') refuse('invoicing.bill.submitted', 'A submitted bill cannot be changed; ask the approver to send it back.', { status: 409 })
  if (bill.sourceModule) refuse('invoicing.invoice.owned', `This bill was raised by ${bill.sourceModule}, which keeps its lines (I-04).`, { status: 409, remedy: `Change the record in ${bill.sourceModule}, then delete this draft for it to be raised again.` })
  const { version, ...rest } = raw
  const input = billFields.parse(rest)
  const party = await partyOf(partyInput(input))
  const worked = await workCoded(input, party.taxCode)
  await refuseDuplicate(party, input.supplierNumber || null, bill.id)
  unit.add({
    sql: `UPDATE invoicing_invoices SET party_module = ?, party_id = ?, party_account_id = ?, bill_to_name = ?, tax_number = ?, number = ?, issue_on = ?, due_on = ?,
      net_minor = ?, tax_minor = ?, total_minor = ?, internal_note = ?, version = version + 1, updated_at = ? WHERE id = ? AND direction = 'in' AND state = 'draft' AND version = ?`,
    params: [party.module, party.id, party.accountId, party.name, input.taxNumber, input.supplierNumber || null, input.issueOn ?? null, input.dueOn ?? null,
      worked.netMinor, worked.taxMinor, worked.netMinor + worked.taxMinor, input.internalNote, nowMs(), bill.id, version],
  }).expect(1, changed)
  writeLines(unit, bill.id, worked)
  unit.audit({ action: 'update', record: ['invoicing.invoice', bill.id], detail: { totalMinor: worked.netMinor + worked.taxMinor } })
}

export function deleteBill(unit: UnitView, bill: Invoice, version: number): void {
  if (bill.state !== 'draft') refuse('invoicing.bill.submitted', 'Only a draft bill can be deleted.', { status: 409 })
  unit.add({ sql: "DELETE FROM invoicing_lines WHERE invoice_id IN (SELECT id FROM invoicing_invoices WHERE id = ? AND state = 'draft' AND version = ?)", params: [bill.id, version] })
  unit.add({ sql: "DELETE FROM invoicing_invoices WHERE id = ? AND direction = 'in' AND state = 'draft' AND version = ?", params: [bill.id, version] }).expect(1, changed)
  unit.audit({ action: 'delete', record: ['invoicing.invoice', bill.id] })
}

/** Keeps an uploaded, checked file as the bill's copy of the supplier's invoice (I-11). */
export async function attachBillFile(unit: UnitView, bill: Invoice, fileId: string): Promise<void> {
  if (bill.state !== 'draft') refuse('invoicing.bill.submitted', 'A submitted bill cannot be changed; ask the approver to send it back.', { status: 409 })
  await attachFile(unit, fileId, { slot: BILL_FILE_SLOT, ownerType: 'invoicing.invoice', ownerId: bill.id })
  unit.add({ sql: "UPDATE invoicing_invoices SET pdf_file_id = ?, updated_at = ? WHERE id = ? AND state = 'draft'", params: [fileId, nowMs(), bill.id] }).expect(1, changed)
}

/** Refuses a supplier number already logged for that supplier, naming the earlier bill (I-11); a one-off supplier matches by name. */
async function refuseDuplicate(party: { module: string | null, id: string | null, name: string }, number: string | null, selfId: string | null): Promise<void> {
  if (!number) return
  const who = party.module
    ? { sql: 'party_module = ? AND party_id = ?', params: [party.module, party.id] }
    : { sql: 'party_module IS NULL AND lower(bill_to_name) = lower(?)', params: [party.name] }
  const earlier = await first<{ id: string, issueOn: string | null }>(
    `SELECT id, issue_on AS issueOn FROM invoicing_invoices WHERE direction = 'in' AND kind = 'invoice' AND id <> ? AND number = ? AND ${who.sql}`, selfId ?? '', number, ...who.params)
  if (earlier) refuse('invoicing.bill.duplicate', `This supplier's invoice ${number} is already logged.`, { status: 409, fields: { supplierNumber: 'invoicing.bill.duplicate' }, remedy: `See bill ${earlier.id}.` })
}

/** Sends a draft bill to the approvers: it needs the supplier's file, number, dates and lines (I-11); one raised by another module has no supplier's file. */
export async function submitBill(unit: UnitView, actor: Actor, bill: Invoice, version: number): Promise<void> {
  if (bill.state !== 'draft') refuse('invoicing.bill.submitted', 'This bill has already been submitted.', { status: 409 })
  if (bill.sourceModule) await refuseWithdrawn(bill)
  const file = bill.sourceModule ? { id: '' } : await first<{ id: string }>("SELECT f.id FROM invoicing_invoices i JOIN core_files f ON f.id = i.pdf_file_id WHERE i.id = ? AND f.state = 'ready'", bill.id)
  if (!file) refuse('invoicing.bill.no-file', 'Attach the supplier\'s invoice before submitting the bill.', { status: 422, fields: { file: 'invoicing.bill.no-file' } })
  const missing = { ...(!bill.number ? { supplierNumber: 'core.form.invalid.required' } : {}), ...(!bill.issueOn ? { issueOn: 'core.form.invalid.required' } : {}) }
  if (Object.keys(missing).length) refuse('invoicing.bill.incomplete', 'A bill needs the supplier\'s invoice number and date.', { status: 422, fields: missing })
  if (!(await linesOf(bill.id)).length || bill.totalMinor <= 0) refuse('invoicing.bill.no-lines', 'A bill needs at least one line with an amount.', { status: 422 })
  await refuseDuplicate({ module: bill.partyModule, id: bill.partyId, name: bill.billToName }, bill.number, bill.id)
  const dueOn = bill.dueOn ?? await dueFrom(bill, bill.issueOn!)
  unit.add({
    // A raised bill was logged by nobody, so whoever submits it stands as its logger for four eyes (I-10).
    sql: "UPDATE invoicing_invoices SET state = 'submitted', due_on = ?, returned_note = '', created_by = coalesce(created_by, ?), version = version + 1, updated_at = ? WHERE id = ? AND direction = 'in' AND state = 'draft' AND version = ?",
    params: [dueOn < bill.issueOn! ? bill.issueOn : dueOn, actor.accountId ?? null, nowMs(), bill.id, version],
  }).expect(1, changed)
  unit.audit({ action: 'state', record: ['invoicing.invoice', bill.id], detail: { from: 'draft', to: 'submitted' } })
  await tellApprovers(unit, bill, version + 1)
}

/** IE-20: everyone who may approve the bill hears it is waiting, but whoever logged it. */
async function tellApprovers(unit: UnitView, bill: Invoice, version: number): Promise<void> {
  const to = (await holdersOf('invoicing.bill.approve', ['invoicing.invoice', bill.id])).filter(id => id !== bill.createdBy)
  if (!to.length) return
  const variables = { supplier: bill.billToName, amount: await formatMoney(bill.totalMinor, bill.currency) }
  await notify(unit, 'invoicing.bill-waiting', { to, variables, dedupeKey: `${bill.id}:${version}`, subject: ['invoicing.invoice', bill.id] })
}

/** Refuses whoever logged the bill, under any of their merged accounts (I-10: four eyes, Owners included). */
export async function requireSecondPerson(actor: Actor, bill: Invoice): Promise<void> {
  if (!actor.accountId || !bill.createdBy) return
  const same = await first(`SELECT 1 AS same WHERE ? IN (${accountScopeSql('?2')})`, bill.createdBy, actor.accountId)
  if (same) refuse('invoicing.bill.own', 'You logged this bill, so someone else approves it.', { status: 403 })
}

/** Approves a submitted bill and posts it, once (IE-20, I-44). */
export async function approveBill(unit: UnitView, actor: Actor, bill: Invoice, input: { version: number, expectedTotalMinor: number }): Promise<void> {
  if (bill.state !== 'submitted') refuse('invoicing.bill.not-submitted', 'Only a submitted bill can be approved.', { status: 409 })
  await requireSecondPerson(actor, bill)
  if (input.expectedTotalMinor !== bill.totalMinor)
    refuse('invoicing.bill.total-differs', `The total shown was ${await formatMoney(input.expectedTotalMinor, bill.currency)} but the bill comes to ${await formatMoney(bill.totalMinor, bill.currency)}.`, { status: 409, remedy: 'Reload it and check the total.' })
  await refuseWithdrawn(bill)
  const lines = await linesOf(bill.id)
  const entries: EntryInput[] = await ownerEntries(unit, bill, lines, 'approve')
  for (const line of lines) {
    if (!line.ownerKey && (line.netMinor || line.taxMinor)) entries.push({ account: line.accountId!, amountMinor: line.netMinor, taxCode: line.taxCode, taxMinor: line.taxMinor, productionId: line.productionId, budgetLineId: line.budgetLineId })
  }
  if (bill.taxMinor) entries.push({ account: { key: 'finance.vat-input' }, amountMinor: bill.taxMinor, forModule: 'finance' })
  entries.push({ account: { key: 'invoicing.payable' }, amountMinor: -bill.totalMinor })
  const at = nowMs()
  const postingId = await postEntries(unit, {
    key: `invoicing:bill:${bill.id}:approve`,
    source: { module: 'invoicing', type: 'invoicing.invoice', id: bill.id },
    kind: 'transfer',
    purpose: 'bill',
    currency: bill.currency,
    postedBy: actor.accountId ?? undefined,
    occurredAt: at,
    entries,
  })
  unit.add({
    sql: "UPDATE invoicing_invoices SET state = 'open', posting_id = ?, issued_by = ?, issued_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND direction = 'in' AND state = 'submitted' AND version = ? AND total_minor = ?",
    params: [postingId, actor.accountId ?? null, at, at, bill.id, input.version, input.expectedTotalMinor],
  }).expect(1, changed)
  await fulfilRequests(unit, bill.id, lines)
  unit.audit({ action: 'state', record: ['invoicing.invoice', bill.id], detail: { from: 'submitted', to: 'open', totalMinor: bill.totalMinor } })
  unit.announce('invoicing.bill.approved', { invoiceId: bill.id, totalMinor: bill.totalMinor }, { record: ['invoicing.invoice', bill.id] })
}

/** Sends a submitted bill back to whoever logged it, with a note they read. */
export async function returnBill(unit: UnitView, actor: Actor, bill: Invoice, input: { version: number, note: string }): Promise<void> {
  if (bill.kind === 'credit_note') refuse('invoicing.credit.not-returned', 'A supplier\'s credit note is discarded, not sent back.', { status: 409 })
  if (bill.state !== 'submitted') refuse('invoicing.bill.not-submitted', 'Only a submitted bill can be sent back.', { status: 409 })
  await requireSecondPerson(actor, bill)
  unit.add({
    sql: "UPDATE invoicing_invoices SET state = 'draft', returned_note = ?, version = version + 1, updated_at = ? WHERE id = ? AND direction = 'in' AND state = 'submitted' AND version = ?",
    params: [input.note, nowMs(), bill.id, input.version],
  }).expect(1, changed)
  unit.audit({ action: 'state', record: ['invoicing.invoice', bill.id], detail: { from: 'submitted', to: 'draft' } })
}

export interface BillRow { id: string, kind: 'invoice' | 'credit_note', number: string | null, supplier: string, issueOn: string | null, dueOn: string | null, totalMinor: number, allocatedMinor: number, state: string, currency: string, mine: boolean, mayApprove: boolean, canPay: boolean }

/** S3: one page of bills and suppliers' credit notes for the list's address; "waiting" leaves out the viewer's own (I-10). */
export async function listBills(actor: Actor, read: ListRead, words: string[]): Promise<{ rows: BillRow[], total: number, canApprove: boolean }> {
  const i = invoicesTable
  const [approver, payer] = await Promise.all([can(actor, 'invoicing.bill.approve'), can(actor, 'payments.disbursement.record')])
  const ownSql = sql`coalesce(${inAccountScope(i.createdBy, actor.accountId ?? '')}, 0)`
  const waiting = read.filters.waiting === true ? (approver.allowed ? sql`NOT ${ownSql}` : sql`0`) : undefined
  const found = words.map(w => sql`(instr(lower(coalesce(${i.number}, '')), ${w}) > 0 OR instr(lower(${i.billToName}), ${w}) > 0)`)
  const where = and(read.where(), eq(i.direction, 'in'), waiting, ...found)
  const db = useDb()
  const rows = await db.select({
    id: i.id, kind: i.kind, number: i.number, supplier: i.billToName, issueOn: i.issueOn, dueOn: i.dueOn, totalMinor: i.totalMinor,
    allocatedMinor: i.allocatedMinor, state: i.state, currency: i.currency, mine: sql<number>`${ownSql}`,
  }).from(i).where(where).orderBy(...read.orderBy()).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(i).where(where) as [{ n: number }]
  return {
    total,
    canApprove: approver.allowed,
    rows: rows.map(r => ({
      ...r,
      mine: !!r.mine,
      mayApprove: approver.allowed && r.state === 'submitted' && !r.mine,
      canPay: payer.allowed && r.kind === 'invoice' && r.state === 'open',
    })),
  }
}

export async function billPowers(actor: Actor, bill: Invoice) {
  const on = { type: 'invoicing.invoice', id: bill.id }
  const mine = !!bill.createdBy && !!actor.accountId && !!(await first(`SELECT 1 AS same WHERE ? IN (${accountScopeSql('?2')})`, bill.createdBy, actor.accountId))
  return {
    mine,
    canSubmit: bill.state === 'draft' && (await can(actor, 'invoicing.bill.log')).allowed,
    canEdit: bill.state === 'draft' && !bill.sourceModule && (await can(actor, 'invoicing.bill.log')).allowed,
    canApprove: bill.state === 'submitted' && !mine && (await can(actor, 'invoicing.bill.approve', on)).allowed,
  }
}
