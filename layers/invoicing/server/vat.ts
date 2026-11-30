// The VAT report (IE-41, S15; rules I-45, I-46): Finance's report (FIN-07), to which this module gives
// its own invoices and bills by time of supply, or by payment under cash accounting, through
// finance.vat-figures; and bad debt relief on written-off VAT invoices six months on, until claimed.
import { all, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import { vatReport as theatreVat, type VatReport as TheatreVat } from '#modules/finance'

export interface Relief { invoiceId: string, number: string, name: string, writtenOffMinor: number, vatMinor: number, claimableOn: string }
export type VatReport = TheatreVat & { relief: Relief[] }

const RELIEF_MONTHS = 6 // not-policy: HMRC's six months for bad debt relief (rule I-45)
const MONTHS = 12 // not-policy: months in a year

/** This module's own lines by code, signed so a credit note takes away: by time of supply (standard). */
export async function ownBySupply(direction: 'out' | 'in', from: string, to: string) {
  return all<{ code: string, net: number, tax: number }>(
    `SELECT l.tax_code AS code, sum(CASE i.kind WHEN 'credit_note' THEN -l.net_minor ELSE l.net_minor END) AS net,
       sum(CASE i.kind WHEN 'credit_note' THEN -l.tax_minor ELSE l.tax_minor END) AS tax
     FROM invoicing_lines l JOIN invoicing_invoices i ON i.id = l.invoice_id
     WHERE i.direction = ? AND i.state IN ('open', 'closed') AND l.tax_code <> 'none' AND coalesce(i.supplied_on, i.issue_on) BETWEEN ? AND ?
     GROUP BY l.tax_code`, direction, from, to)
}

// Money given back on a credit note takes its share off, as money paid on an invoice adds it (IE-16).
const SIGN = "(CASE i.kind WHEN 'credit_note' THEN -1 ELSE 1 END)"

/** Under cash accounting: each payment's share of its invoice's lines, on the day it was allocated (I-30). */
export async function ownByPayment(direction: 'out' | 'in', from: string, to: string) {
  return all<{ code: string, net: number, tax: number }>(
    `SELECT l.tax_code AS code, round(sum(${SIGN} * l.net_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS net, round(sum(${SIGN} * l.tax_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS tax
     FROM invoicing_allocations a JOIN invoicing_invoices i ON i.id = a.invoice_id JOIN invoicing_lines l ON l.invoice_id = i.id
     WHERE i.direction = ? AND a.kind IN ('payment', 'reversal') AND l.tax_code <> 'none' AND i.total_minor > 0 AND a.on_date BETWEEN ? AND ?
     GROUP BY l.tax_code`, direction, from, to)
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
export async function reliefDue(): Promise<Relief[]> {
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

/** Records that the relief on a written-off invoice has been claimed, so it is listed once (I-45). */
export async function recordRelief(unit: UnitView, actor: Actor, invoiceId: string): Promise<void> {
  const due = (await reliefDue()).find(r => r.invoiceId === invoiceId)
  if (!due) refuse('invoicing.vat.no-relief', 'There is no bad debt relief to claim on that invoice.', { status: 409 }) // not-policy: HTTP status
  const on = await today()
  unit.add({ sql: 'UPDATE invoicing_invoices SET relief_claimed_on = ?, relief_claimed_by = ?, updated_at = ? WHERE id = ? AND relief_claimed_on IS NULL', params: [on, actor.accountId ?? null, nowMs(), invoiceId] })
    .expect(1, { code: 'invoicing.vat.relief-recorded', reason: 'The claim on this invoice was recorded a moment ago.' })
  unit.audit({ action: 'update', record: ['invoicing.invoice', invoiceId], detail: { reliefClaimedOn: on, vatMinor: due!.vatMinor } })
}
