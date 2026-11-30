// Invoicing's figures for Reports (spec 05, core.measure): what invoices out are owed and overdue, as a
// level on a day, and what was invoiced, net of VAT. Aggregates of Invoicing's own rows, never a name.
import { all, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { previousDate } from '#kit/clock'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
export const PARTY_KIND = "CASE WHEN i.party_module IS NULL THEN 'one-off' WHEN i.party_module = 'core' THEN 'person' ELSE i.party_module END"
const OWED = (overdue: boolean) => `SELECT ${PARTY_KIND} AS party_kind, i.currency,
    sum(i.total_minor - coalesce((SELECT sum(a.amount_minor) FROM invoicing_allocations a WHERE a.invoice_id = i.id AND a.on_date <= ?1), 0)) AS value
  FROM invoicing_invoices i WHERE i.direction = 'out' AND i.kind = 'invoice' AND i.state IN ('open', 'closed') AND i.issue_on <= ?1
    ${overdue ? 'AND i.due_on < ?1' : ''}
  GROUP BY party_kind, i.currency HAVING value <> 0`

/** The last day of each month the period meets, the last cut to the period's end. */
export function monthEnds(from: string, to: string): { month: string, day: string }[] {
  const ends: { month: string, day: string }[] = []
  let [year, month] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))] // not-policy: positions in an ISO date
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    const [nextYear, nextMonth] = month === 12 ? [year + 1, 1] : [year, month + 1] // not-policy: months in a year
    const day = previousDate(`${nextYear}-${String(nextMonth).padStart(2, '0')}-01`)
    ends.push({ month: key, day: day < to ? day : to })
    if (key >= to.slice(0, 7)) return ends // not-policy: YYYY-MM of a date
    ;[year, month] = [nextYear, nextMonth]
  }
}

/** Outstanding or overdue (a level): at the period's end, or at each month's end when asked by month. */
export async function owed(query: MeasureQuery, overdue: boolean): Answer {
  if (query.scope) return 'unsupported'
  const days = query.by.includes('month') ? monthEnds(query.from, query.to) : [{ month: '', day: query.to }]
  const rows: MeasureRow[] = []
  for (const { month, day } of days) {
    for (const r of await all<{ party_kind: string, currency: string, value: number }>(OWED(overdue), day)) {
      const keys: MeasureRow['keys'] = {}
      if (query.by.includes('month')) keys.month = month
      if (query.by.includes('invoicing.party-kind')) keys['invoicing.party-kind'] = r.party_kind
      const at = rows.find(x => x.currency === r.currency && JSON.stringify(x.keys) === JSON.stringify(keys))
      if (at) at.value += r.value
      else rows.push({ keys, value: r.value, currency: r.currency })
    }
  }
  return { rows }
}

const INVOICED_KEY: Partial<Record<Breakdown, string>> = {
  'month': 'substr(i.issue_on, 1, 7)', // not-policy: YYYY-MM of a date
  'production': "coalesce(l.production_id, 'none')",
  'invoicing.direction': 'i.direction',
}

/** Invoiced (a sum): issued invoices and bills less credit notes, net of VAT, by the day each was issued. */
export async function invoiced(query: MeasureQuery): Answer {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (kind && kind !== 'production' && kind !== 'season') return 'unsupported'
  const scope = kind === 'production' ? ' AND l.production_id = ?' : kind === 'season' ? ' AND l.production_id IN (SELECT id FROM core_productions WHERE season_id = ?)' : ''
  const groups = query.by.map((k, n) => `${INVOICED_KEY[k]} AS g${n}`)
  const found = await all<Record<string, unknown>>(
    `SELECT ${[...groups, 'i.currency AS currency', "sum(CASE WHEN i.kind = 'credit_note' THEN -l.net_minor ELSE l.net_minor END) AS value"].join(', ')}
      FROM invoicing_lines l JOIN invoicing_invoices i ON i.id = l.invoice_id
      WHERE i.state IN ('open', 'closed') AND i.issue_on BETWEEN ? AND ?${scope}
      GROUP BY ${[...query.by.map((_, n) => `g${n}`), 'i.currency'].join(', ')}`, query.from, query.to, ...(kind ? [id] : []))
  return { rows: found.map(r => ({ keys: Object.fromEntries(query.by.map((k, n) => [k, String(r[`g${n}`])])), value: Number(r.value ?? 0), currency: String(r.currency) })) }
}
