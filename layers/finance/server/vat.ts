// The VAT report (FIN-07, decision in docs/specs/box-office-payments-ledger/12-vat-report.md): VAT on
// sales and purchases by code for a range of days, from the ledger by when each posting happened.
import { z } from 'zod'
import { refuse, today, usePoint, useSetting } from '#kit'
import { listPeriods } from './periods'
import { ledgerRangeOf, toCsv } from './reports'
import { listTaxCodes, taxTotals, type TaxTotal } from './tax'
import { major as majorIn } from './sealed'
import type { VatFigures, VatLine } from './points/vat-figures'

export interface VatRow extends VatLine { label: string }
export interface VatReport {
  registered: boolean
  scheme: 'standard' | 'cash'
  from: string
  to: string
  sales: VatRow[]
  purchases: VatRow[]
  /** VAT on Finance's two VAT accounts that carries no code, such as a journal. */
  otherOutputMinor: number
  otherInputMinor: number
  outputMinor: number
  inputMinor: number
  /** Positive to pay, negative to reclaim. */
  dueMinor: number
  /** The modules that gave their own figures, by their own tax points. */
  ownFigures: string[]
}

type Sums = Map<string, { netMinor: number, taxMinor: number }>
const add = (sums: Sums, code: string, netMinor: number, taxMinor: number) => {
  const now = sums.get(code) ?? { netMinor: 0, taxMinor: 0 }
  sums.set(code, { netMinor: now.netMinor + netMinor, taxMinor: now.taxMinor + taxMinor })
}
const taxOf = (sums: Sums) => [...sums.values()].reduce((n, s) => n + s.taxMinor, 0)

/** Coded entries (sales credited, purchases debited), and the VAT accounts' movement beyond them. */
function fromLedger(totals: TaxTotal[], sales: Sums, purchases: Sums): { otherOutputMinor: number, otherInputMinor: number } {
  const theirSales: Sums = new Map()
  const theirPurchases: Sums = new Map()
  let output = 0
  let input = 0
  for (const t of totals) {
    if (t.vatAccount === 'output') output -= t.amountMinor
    else if (t.vatAccount === 'input') input += t.amountMinor
    else if (t.accountKind === 'income' || t.accountKind === 'liability') add(theirSales, t.taxCode, -t.amountMinor, -t.taxMinor)
    else if (t.accountKind === 'expense' || t.accountKind === 'asset') add(theirPurchases, t.taxCode, t.amountMinor, t.taxMinor)
  }
  for (const [code, v] of theirSales) add(sales, code, v.netMinor, v.taxMinor)
  for (const [code, v] of theirPurchases) add(purchases, code, v.netMinor, v.taxMinor)
  return { otherOutputMinor: output - taxOf(theirSales), otherInputMinor: input - taxOf(theirPurchases) }
}

/** The range the screen opens on: the last closed period, else this month so far. */
export async function openingVatRange(): Promise<{ from: string, to: string }> {
  const now = await today()
  const closed = (await listPeriods()).filter(p => p.closed && p.endsOn <= now).at(-1)
  return closed ? { from: closed.startsOn, to: closed.endsOn } : { from: `${now.slice(0, 7)}-01`, to: now }
}

/** FIN-07: the theatre's VAT for the days `from` to `to`, every module's, read once. */
export async function vatReport(from: string, to: string): Promise<VatReport> {
  if (to < from) refuse('finance.vat.backwards', 'The last day is before the first.', { status: 422, fields: { to: 'finance.vat.backwards' } }) // not-policy: HTTP status
  const registered = await useSetting('finance.tax.registered') === true
  const scheme = await useSetting('finance.tax.scheme') === 'cash' ? 'cash' : 'standard'
  const sales: Sums = new Map()
  const purchases: Sums = new Map()
  const given = []
  for (const { module, value } of await usePoint<VatFigures>('finance.vat-figures')) {
    const figures = await value.figures({ from, to, scheme })
    if (figures) given.push({ module, figures })
  }
  const ownFigures = given.map(g => g.module)
  const other = fromLedger(await taxTotals(await ledgerRangeOf(from, to), { exceptModules: ownFigures }), sales, purchases)
  for (const { figures } of given) {
    for (const r of figures.sales) add(sales, r.code, r.netMinor, r.taxMinor)
    for (const r of figures.purchases) add(purchases, r.code, r.netMinor, r.taxMinor)
    other.otherOutputMinor += figures.otherOutputMinor ?? 0
    other.otherInputMinor += figures.otherInputMinor ?? 0
  }
  const { otherOutputMinor, otherInputMinor } = other
  const codes = new Map((await listTaxCodes()).map(c => [c.code, c]))
  const onReturn = (code: string) => code !== 'none' && codes.get(code)?.inScope !== false
  const rowsOf = (sums: Sums) => [...sums].filter(([code]) => onReturn(code)).map(([code, s]) => ({ code, label: codes.get(code)?.label ?? code, ...s })).sort((a, b) => a.code.localeCompare(b.code))
  const outputMinor = taxOf(sales) + otherOutputMinor
  const inputMinor = taxOf(purchases) + otherInputMinor
  return { registered, scheme, from, to, sales: rowsOf(sales), purchases: rowsOf(purchases), otherOutputMinor, otherInputMinor, outputMinor, inputMinor, dueMinor: outputMinor - inputMinor, ownFigures }
}

const major = (minor: number) => majorIn(minor, 'GBP') // not-policy: a VAT return is in sterling

export const VAT_CSV_WORDS = ['section', 'code', 'net', 'vat', 'sales', 'purchases', 'other', 'output', 'input', 'due'] as const
export type VatCsvWords = Record<typeof VAT_CSV_WORDS[number], string>

/** The days a VAT screen or download asks for; either left out opens on the last closed period. */
export const vatRange = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).strict()

/** The same figures as a CSV: one row per code and side, then the totals. Amounts are plain numbers. */
export function vatCsv(report: VatReport, words: VatCsvWords): string {
  const rows: Record<string, string>[] = []
  for (const side of ['sales', 'purchases'] as const) {
    for (const r of report[side]) rows.push({ section: words[side], code: r.label, net: major(r.netMinor), vat: major(r.taxMinor) })
  }
  if (report.otherOutputMinor) rows.push({ section: words.sales, code: words.other, net: '', vat: major(report.otherOutputMinor) })
  if (report.otherInputMinor) rows.push({ section: words.purchases, code: words.other, net: '', vat: major(report.otherInputMinor) })
  for (const [label, minor] of [[words.output, report.outputMinor], [words.input, report.inputMinor], [words.due, report.dueMinor]] as const) rows.push({ section: label, code: '', net: '', vat: major(minor) })
  return toCsv(rows, (['section', 'code', 'net', 'vat'] as const).map(key => ({ key, label: words[key] })))
}
