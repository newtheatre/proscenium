// Passes in Box office's figures (BO-64, PR 514's design): a pass is sold once and its money is pass
// income when paid, never a performance's, so those figures go by day and pass; its entries count by performance.
import { sql } from 'drizzle-orm'
import { all, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { dayRule, operatingDayAt, operatingDayBounds } from '#modules/core'
import { accountMovements } from '#modules/finance'
import { countTickets, PASS_ENTRY, PERFORMANCE_KEYS } from './measures'

export const PASS_TYPE: Breakdown = 'box-office.pass-type'
export const PASS_SALE_KEYS: Breakdown[] = ['day', 'month', PASS_TYPE]
export const PASS_ENTRY_KEYS: Breakdown[] = [...PERFORMANCE_KEYS, PASS_TYPE]

const monthOf = (day: string) => day.slice(0, 7) // not-policy: YYYY-MM of a YYYY-MM-DD date

/** Adds `value` to the row for these keys, made on first use. */
function tally(out: Map<string, MeasureRow>, keys: Record<string, string>, value: number, currency?: string): void {
  const id = JSON.stringify([keys, currency ?? null])
  const row = out.get(id) ?? { keys, value: 0, ...(currency ? { currency } : {}) }
  row.value += value
  out.set(id, row)
}

/** The period as instants, or null for a scope (no performance answers for a pass) or before setup sets the time zone. */
async function window(query: MeasureQuery) {
  const rule = await dayRule()
  if (query.scope || !rule) return null
  return { rule, start: operatingDayBounds(query.from, rule).start, end: operatingDayBounds(query.to, rule).end }
}

/** Passes sold in a sale (not given by staff or imported), on the operating day each was issued, less any made void. */
export async function countPassesSold(query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const span = await window(query)
  if (!span) return 'unsupported'
  const only = query.filter ? JSON.stringify(query.filter.values) : null
  const found = await all<{ pass_type_id: string, issued_at: number }>(`SELECT pass_type_id, issued_at FROM box_office_passes
    WHERE state = 'active' AND order_line_id IS NOT NULL AND issued_at >= ? AND issued_at < ?${only ? ' AND pass_type_id IN (SELECT value FROM json_each(?))' : ''}`,
  span.start, span.end, ...(only ? [only] : []))
  const out = new Map<string, MeasureRow>()
  for (const p of found) {
    const day = operatingDayAt(p.issued_at, span.rule)
    const known: Record<string, string> = { day, month: monthOf(day), [PASS_TYPE]: p.pass_type_id }
    tally(out, Object.fromEntries(query.by.map(k => [k, known[k]!])), 1)
  }
  return { rows: [...out.values()] }
}

/** Pass income from the ledger, on the operating day each posting happened: sales, and credit moved in from tickets a pass covers. */
export async function sumPassIncome(query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const span = await window(query)
  if (!span) return 'unsupported'
  const out = new Map<string, MeasureRow>()
  for (const m of await accountMovements('box-office', 'box-office.pass-income', span.start, span.end)) {
    const day = operatingDayAt(m.occurredAt, span.rule)
    const known: Record<string, string> = { day, month: monthOf(day) }
    tally(out, Object.fromEntries(query.by.map(k => [k, known[k]!])), m.creditsMinor, m.currency)
  }
  return { rows: [...out.values()] }
}

/** Valid tickets that are a pass's entry, by performance or pass. */
export const countPassEntries = (query: MeasureQuery) => countTickets(query, { where: sql`${PASS_ENTRY}`, uses: ['line'] })
