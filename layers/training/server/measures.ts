// Training's figures for Reports (TR-51, amended part 5): counts only, keyed by course, competency, quiz
// step, how a record was earned, how a place ended and month; never a name or an account.
import { all, today, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { previousDate } from '#kit/clock'
import { dayBounds } from '#modules/core'
import { WAY_OF } from '../shared/states'
import { holdersOfCompetency } from './verdicts'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
interface Span { month: string, start: number, end: number }

/** What a count reads: SQL for each own key, the instant column that places a row, and the rows. */
export interface Counted { keys: Partial<Record<Breakdown, string>>, at: string, from: string }

const month = (date: string) => date.slice(0, 7) // not-policy: the YYYY-MM of an ISO date

/** The period as instants, one span per calendar month when the figure is asked for by month. */
async function spans(query: MeasureQuery): Promise<Span[]> {
  const out: Span[] = []
  let first = query.by.includes('month') ? `${month(query.from)}-01` : query.from
  while (first <= query.to) {
    const next = query.by.includes('month') ? `${month(previousDate(first, -32))}-01` : previousDate(query.to, -1) // not-policy: past the end of any month
    const from = first < query.from ? query.from : first
    const to = previousDate(next) < query.to ? previousDate(next) : query.to
    out.push({ month: query.by.includes('month') ? month(first) : '', start: (await dayBounds(from)).start, end: (await dayBounds(to)).end })
    first = next
  }
  return out
}

/** One count per group of the asked keys, span by span; a scope is not something Training's records have. */
export async function counted(query: MeasureQuery, c: Counted): Answer {
  if (query.scope) return 'unsupported'
  const by = query.by.filter(k => k !== 'month')
  const select = [...by.map((k, i) => `${c.keys[k]} AS g${i}`), 'count(*) AS value'].join(', ')
  const group = by.length ? ` GROUP BY ${by.map((_, i) => `g${i}`).join(', ')}` : ''
  const rows: MeasureRow[] = []
  for (const span of await spans(query)) {
    const found = await all<Record<string, unknown>>(`SELECT ${select} ${c.from} AND ${c.at} >= ?1 AND ${c.at} < ?2${group}`, span.start, span.end)
    for (const r of found) {
      const keys: MeasureRow['keys'] = Object.fromEntries(by.map((k, i) => [k, String(r[`g${i}`])]))
      if (span.month) keys.month = span.month
      rows.push({ keys, value: Number(r.value) })
    }
  }
  return { rows }
}

/** The way to learn of a step kind, as SQL over a column holding the kind (W1). */
export const wayOf = (column: string) => `CASE ${column} ${Object.entries(WAY_OF).map(([kind, way]) => `WHEN '${kind}' THEN '${way}'`).join(' ')} END`

/** People holding each active competency now (a level): only for a period that reaches today. */
export async function holders(query: MeasureQuery): Answer {
  if (query.scope || query.to < await today()) return 'unsupported'
  const competencies = await all<{ id: string }>('SELECT id FROM training_competencies WHERE status = \'active\' ORDER BY id')
  const each = await Promise.all(competencies.map(async c => ({ id: c.id, people: await holdersOfCompetency(c.id) })))
  if (query.by.includes('training.competency')) return { rows: each.map(c => ({ keys: { 'training.competency': c.id }, value: c.people.length })) }
  return { rows: [{ keys: {}, value: new Set(each.flatMap(c => c.people)).size }] }
}

/** Attempts with no earlier attempt by the same account at the same step. */
export const FIRST_ATTEMPTS = `FROM training_quiz_attempts a WHERE a.kind = 'attempt' AND NOT EXISTS (SELECT 1 FROM training_quiz_attempts e
  WHERE e.account_id = a.account_id AND e.step_id = a.step_id AND e.kind = 'attempt' AND (e.created_at < a.created_at OR (e.created_at = a.created_at AND e.id < a.id)))` // exact-account: one row's own account
