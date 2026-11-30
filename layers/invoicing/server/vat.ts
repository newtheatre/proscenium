// The VAT report (IE-41, S15; rules I-45, I-46): VAT on sales and purchases by code for a range of
// days, this module's own invoices and bills from its own rows (by time of supply, or by payment
// under cash accounting), everything else through Finance's taxTotals. Bad debt relief lists
// written-off VAT invoices six months on, until the claim is recorded against the invoice.
import { all, nowMs, refuse, today, useSetting, type Actor, type UnitView } from '#kit'
import { listPeriods, listTaxCodes, rangeOf, taxTotals, type TaxTotal } from '#modules/finance'

export interface VatRow { code: string, label: string, netMinor: number, taxMinor: number }
export interface Relief { invoiceId: string, number: string, name: string, writtenOffMinor: number, vatMinor: number, claimableOn: string }
export interface VatReport {
  registered: boolean
  scheme: 'standard' | 'cash'
  from: string
  to: string
  sales: VatRow[]
  purchases: VatRow[]
  /** VAT on Finance's two VAT accounts from other modules that carries no code, such as a journal. */
  otherOutputMinor: number
  otherInputMinor: number
  outputMinor: number
  inputMinor: number
  /** Positive to pay, negative to reclaim. */
  dueMinor: number
  relief: Relief[]
}

const RELIEF_MONTHS = 6 // not-policy: HMRC's six months for bad debt relief (rule I-45)
const OWN = ['invoicing']
const MONTHS = 12 // not-policy: months in a year

type Sums = Map<string, { netMinor: number, taxMinor: number }>
const add = (sums: Sums, code: string, netMinor: number, taxMinor: number) => {
  const now = sums.get(code) ?? { netMinor: 0, taxMinor: 0 }
  sums.set(code, { netMinor: now.netMinor + netMinor, taxMinor: now.taxMinor + taxMinor })
}

/** This module's own lines by code, signed so a credit note takes away: by time of supply (standard). */
async function ownBySupply(direction: 'out' | 'in', from: string, to: string) {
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
async function ownByPayment(direction: 'out' | 'in', from: string, to: string) {
  return all<{ code: string, net: number, tax: number }>(
    `SELECT l.tax_code AS code, round(sum(${SIGN} * l.net_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS net, round(sum(${SIGN} * l.tax_minor * CAST(a.amount_minor AS REAL) / i.total_minor)) AS tax
     FROM invoicing_allocations a JOIN invoicing_invoices i ON i.id = a.invoice_id JOIN invoicing_lines l ON l.invoice_id = i.id
     WHERE i.direction = ? AND a.kind IN ('payment', 'reversal') AND l.tax_code <> 'none' AND i.total_minor > 0 AND a.on_date BETWEEN ? AND ?
     GROUP BY l.tax_code`, direction, from, to)
}

const taxOf = (sums: Sums) => [...sums.values()].reduce((n, s) => n + s.taxMinor, 0)

/** Other modules' coded entries (sales credited, purchases debited), and the VAT accounts' movement beyond them. */
function fromLedger(totals: TaxTotal[], sales: Sums, purchases: Sums): { otherOutputMinor: number, otherInputMinor: number } {
  const theirSales: Sums = new Map()
  const theirPurchases: Sums = new Map()
  let output = 0
  let input = 0
  for (const t of totals) {
    if (t.vatAccount === 'output') output -= t.amountMinor
    else if (t.vatAccount === 'input') input += t.amountMinor
    else if (t.accountKind === 'income') add(theirSales, t.taxCode, -t.amountMinor, -t.taxMinor)
    else if (t.accountKind === 'expense') add(theirPurchases, t.taxCode, t.amountMinor, t.taxMinor)
  }
  for (const [code, v] of theirSales) add(sales, code, v.netMinor, v.taxMinor)
  for (const [code, v] of theirPurchases) add(purchases, code, v.netMinor, v.taxMinor)
  return { otherOutputMinor: output - taxOf(theirSales), otherInputMinor: input - taxOf(theirPurchases) }
}

/** The range the screen opens on: the last closed Finance period, else this month so far. */
export async function openingVatRange(): Promise<{ from: string, to: string }> {
  const now = await today()
  const closed = (await listPeriods()).filter(p => p.closed && p.endsOn <= now).at(-1)
  return closed ? { from: closed.startsOn, to: closed.endsOn } : { from: `${now.slice(0, 7)}-01`, to: now }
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

export async function vatReport(from: string, to: string): Promise<VatReport> {
  if (to < from) refuse('invoicing.vat.backwards', 'The last day is before the first.', { status: 422, fields: { to: 'invoicing.vat.backwards' } }) // not-policy: HTTP status
  const registered = await useSetting('finance.tax.registered') === true
  const scheme = await useSetting('finance.tax.scheme') === 'cash' ? 'cash' : 'standard'
  const sales: Sums = new Map()
  const purchases: Sums = new Map()
  const own = scheme === 'cash' ? ownByPayment : ownBySupply
  for (const r of await own('out', from, to)) add(sales, r.code, r.net, r.tax)
  for (const r of await own('in', from, to)) add(purchases, r.code, r.net, r.tax)
  const { otherOutputMinor, otherInputMinor } = fromLedger(await taxTotals(await rangeOf(from, to), { exceptModules: OWN }), sales, purchases)
  const labels = new Map((await listTaxCodes()).map(c => [c.code, c.label]))
  const rowsOf = (sums: Sums) => [...sums].filter(([code]) => code !== 'none').map(([code, s]) => ({ code, label: labels.get(code) ?? code, ...s })).sort((a, b) => a.code.localeCompare(b.code))
  const outputMinor = taxOf(sales) + otherOutputMinor
  const inputMinor = taxOf(purchases) + otherInputMinor
  return { registered, scheme, from, to, sales: rowsOf(sales), purchases: rowsOf(purchases), otherOutputMinor, otherInputMinor, outputMinor, inputMinor, dueMinor: outputMinor - inputMinor, relief: scheme === 'standard' ? await reliefDue() : [] }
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

const guard = (text: string) => {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const major = (minor: number) => (minor / 100).toFixed(2) // not-policy: pence to pounds

/** The same figures as a CSV: one row per code and side, then the totals. Amounts are plain numbers. */
export function vatCsv(report: VatReport, words: { headers: string[], side: (side: 'sales' | 'purchases') => string, other: string, output: string, input: string, due: string }): string {
  const lines = [words.headers.map(guard).join(',')]
  for (const side of ['sales', 'purchases'] as const) {
    for (const r of report[side]) lines.push([guard(words.side(side)), guard(r.label), major(r.netMinor), major(r.taxMinor)].join(','))
  }
  if (report.otherOutputMinor) lines.push([guard(words.side('sales')), guard(words.other), '', major(report.otherOutputMinor)].join(','))
  if (report.otherInputMinor) lines.push([guard(words.side('purchases')), guard(words.other), '', major(report.otherInputMinor)].join(','))
  for (const [label, minor] of [[words.output, report.outputMinor], [words.input, report.inputMinor], [words.due, report.dueMinor]] as const) lines.push([guard(label), '', '', major(minor)].join(','))
  return `${lines.join('\r\n')}\r\n`
}
