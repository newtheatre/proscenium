// The VAT report (IE-41, S15; I-45, I-46): Finance's (FIN-07), given this module's own figures through
// finance.vat-figures, and bad debt relief on written-off VAT invoices six months on, until claimed.
import { z } from 'zod'
import { all, moneyInWords, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import { filedWithinSql, ledgerRangeOf, postEntries, vatReport as theatreVat, type VatReport as TheatreVat } from '#modules/finance'

export interface Relief { invoiceId: string, number: string, name: string, writtenOffMinor: number, vatMinor: number, claimableOn: string }
export type VatReport = TheatreVat & { relief: Relief[] }

const RELIEF_MONTHS = 6 // not-policy: HMRC's six months for bad debt relief (rule I-45)
const MONTHS = 12 // not-policy: months in a year

/** As the ledger reads (R1, FIN-W1): whole periods by the period filed in, other ranges by the later of date and recording. */
async function datedWithin(dateSql: string, atSql: string, from: string, to: string): Promise<{ sql: string, params: (string | number)[] }> {
  const range = await ledgerRangeOf(from, to)
  if (range.periods) return { sql: filedWithinSql(dateSql, atSql), params: [from, to] }
  return { sql: `(${dateSql} >= ? OR ${atSql} >= ?) AND ${dateSql} <= ? AND ${atSql} < ?`, params: [from, range.startsAt, to, range.endsAt] }
}

// Ruling R6: an owner's deduction line is the other side's supply (a bar tab on a bill is a sale), counted there turned positive.
const DEDUCTION = '(l.net_minor < 0 OR l.tax_minor < 0)'
const SIDE = `(CASE WHEN ${DEDUCTION} THEN (CASE i.direction WHEN 'in' THEN 'out' ELSE 'in' END) ELSE i.direction END)`
// A credit note takes its share off, as money paid on an invoice adds it (IE-16).
const SIGN = `(CASE i.kind WHEN 'credit_note' THEN -1 ELSE 1 END) * (CASE WHEN ${DEDUCTION} THEN -1 ELSE 1 END)`

/** This module's own lines by code, sales ('out') or purchases ('in'), signed: by time of supply (standard). */
export async function ownBySupply(side: 'out' | 'in', from: string, to: string) {
  const within = await datedWithin('coalesce(i.supplied_on, i.issue_on)', 'coalesce(i.issued_at, i.created_at)', from, to)
  return all<{ code: string, net: number, tax: number }>(
    `SELECT l.tax_code AS code, sum(${SIGN} * l.net_minor) AS net, sum(${SIGN} * l.tax_minor) AS tax
     FROM invoicing_lines l JOIN invoicing_invoices i ON i.id = l.invoice_id
     WHERE ${SIDE} = ? AND i.state IN ('open', 'closed') AND l.tax_code <> 'none' AND ${within.sql}
     GROUP BY l.tax_code`, side, ...within.params)
}

/** Under cash accounting: each payment's share of its invoice's lines, on the day it was allocated (I-30). */
export async function ownByPayment(side: 'out' | 'in', from: string, to: string) {
  const within = await datedWithin('a.on_date', 'a.created_at', from, to)
  return all<{ code: string, net: number, tax: number }>(
    `SELECT l.tax_code AS code, round(sum(${SIGN} * l.net_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS net, round(sum(${SIGN} * l.tax_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS tax
     FROM invoicing_allocations a JOIN invoicing_invoices i ON i.id = a.invoice_id JOIN invoicing_lines l ON l.invoice_id = i.id
     WHERE ${SIDE} = ? AND a.kind IN ('payment', 'reversal') AND l.tax_code <> 'none' AND i.total_minor > 0 AND ${within.sql}
     GROUP BY l.tax_code`, side, ...within.params)
}

function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const total = y * MONTHS + (m - 1) + months
  const year = Math.floor(total / MONTHS)
  const month = total % MONTHS + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** I-45: written-off VAT invoices whose relief is claimable by today and not yet recorded. */
async function reliefDue(): Promise<Relief[]> {
  const rows = await all<{ id: string, number: string, name: string, total: number, tax: number, due: string, supply: string, written: number }>(
    `SELECT i.id, i.number, i.bill_to_name AS name, i.total_minor AS total, i.tax_minor AS tax, i.due_on AS due, coalesce(i.supplied_on, i.issue_on) AS supply,
       (SELECT sum(a.amount_minor) FROM invoicing_allocations a WHERE a.invoice_id = i.id AND a.kind = 'write_off') AS written
     FROM invoicing_invoices i
     WHERE i.direction = 'out' AND i.kind = 'invoice' AND i.seller_tax_number IS NOT NULL AND i.tax_minor > 0 AND i.relief_claimed_on IS NULL
       AND EXISTS (SELECT 1 FROM invoicing_allocations a WHERE a.invoice_id = i.id AND a.kind = 'write_off')
     ORDER BY i.due_on`)
  const on = await today()
  return rows
    .map(r => ({ invoiceId: r.id, number: r.number, name: r.name, writtenOffMinor: r.written, vatMinor: Math.round(r.written * r.tax / r.total), claimableOn: addMonths(r.due > r.supply ? r.due : r.supply, RELIEF_MONTHS) }))
    .filter(r => r.claimableOn <= on && r.vatMinor > 0)
}

/** Finance's figures, with this module's own, and the relief due under standard accounting. */
export async function vatReport(from: string, to: string): Promise<VatReport> {
  const report = await theatreVat(from, to)
  return { ...report, relief: report.scheme === 'standard' ? await reliefDue() : [] }
}

/** I-45: relief claimed between `from` and `to`, by the day each was claimed: input VAT, HMRC's box 4. */
export async function reliefClaimed(from: string, to: string): Promise<number> {
  const rows = await all<{ total: number, tax: number, written: number }>(
    `SELECT i.total_minor AS total, i.tax_minor AS tax,
       (SELECT sum(a.amount_minor) FROM invoicing_allocations a WHERE a.invoice_id = i.id AND a.kind = 'write_off') AS written
     FROM invoicing_invoices i WHERE i.relief_claimed_on BETWEEN ? AND ? AND i.total_minor > 0`, from, to)
  return rows.reduce((n, r) => n + Math.round(r.written * r.tax / r.total), 0)
}

export const reliefFields = z.object({ expectedVatMinor: z.number().int().min(0) }).strict()

/** Claims the relief on a written-off invoice (I-45): the VAT back from bad debts to Finance's VAT on purchases, listed once. */
export async function recordRelief(unit: UnitView, actor: Actor, invoiceId: string, input: z.infer<typeof reliefFields>): Promise<void> {
  const due = (await reliefDue()).find(r => r.invoiceId === invoiceId)
  if (!due) refuse('invoicing.vat.no-relief', 'There is no bad debt relief to claim on that invoice.', { status: 409 }) // not-policy: HTTP status
  if (input.expectedVatMinor !== due!.vatMinor)
    refuse('invoicing.vat.relief-differs', `The relief shown was ${await moneyInWords(input.expectedVatMinor)} but ${await moneyInWords(due!.vatMinor)} is due.`, { status: 409, remedy: 'Reload it and check the amount.' }) // not-policy: HTTP status
  const on = await today()
  const at = nowMs()
  await postEntries(unit, {
    key: `invoicing:relief:${invoiceId}`,
    source: { module: 'invoicing', type: 'invoicing.invoice', id: invoiceId },
    kind: 'transfer',
    purpose: 'write_off',
    postedBy: actor.accountId ?? undefined,
    occurredAt: at,
    entries: [{ account: { key: 'finance.vat-input' }, amountMinor: due!.vatMinor, forModule: 'finance' }, { account: { key: 'invoicing.bad-debts' }, amountMinor: -due!.vatMinor }],
  })
  unit.add({ sql: 'UPDATE invoicing_invoices SET relief_claimed_on = ?, relief_claimed_by = ?, updated_at = ? WHERE id = ? AND relief_claimed_on IS NULL', params: [on, actor.accountId ?? null, at, invoiceId] })
    .expect(1, { code: 'invoicing.vat.relief-recorded', reason: 'The claim on this invoice was recorded a moment ago.' })
  unit.audit({ action: 'update', record: ['invoicing.invoice', invoiceId], detail: { reliefClaimedOn: on, vatMinor: due!.vatMinor } })
}
