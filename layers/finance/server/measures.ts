// Finance's figures for Reports (REP-20, core.measure): income and deferred income from sealed postings,
// keyed by the entries' production and performance tags and their account, on the operating day each
// posting happened. `readFigure` also serves Payments, whose figures are keyed by a moment the same way.
import { all, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { dayBounds, dayRule, operatingDayAt } from '#modules/core'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>

export const ACCOUNT_KEY = 'finance.account-kind'
/** A key with no value, such as the performance of an entry tagged with its production only. */
export const NONE = 'none'
const TIME_KEYS: Breakdown[] = ['day', 'month']
const SEALED = 'EXISTS (SELECT 1 FROM finance_seals s WHERE s.posting_id = p.id)'
const ENTRIES = 'FROM finance_entries e JOIN finance_postings p ON p.id = e.posting_id JOIN finance_accounts a ON a.id = e.account_id'
const TAGS: Partial<Record<Breakdown, string>> = {
  production: 'e.production_id',
  performance: 'e.performance_id',
  season: '(SELECT pr.season_id FROM core_productions pr WHERE pr.id = e.production_id)',
  [ACCOUNT_KEY]: 'e.account_id',
}
export const INCOME_KEYS: Breakdown[] = ['production', 'performance', 'season', 'day', 'month', ACCOUNT_KEY]
export const DEFERRED_KEYS: Breakdown[] = ['production', 'performance', 'season', ACCOUNT_KEY]

/** How a figure is read: SQL for each key, the rows after FROM, the moment that places a row in a day, the sum and the currency. */
export interface FigureSql {
  keys: Partial<Record<Breakdown, string>>
  from: string
  params: unknown[]
  at: string
  value: string
  currency: string
}

/** The instants the period's operating days cover, the last included. */
export async function periodInstants(query: Pick<MeasureQuery, 'from' | 'to'>): Promise<{ start: number, end: number }> {
  return { start: (await dayBounds(query.from)).start, end: (await dayBounds(query.to)).end }
}

/** Groups by the asked keys and currency, a day or a month placed in the theatre's days; rows of nought are left out. */
export async function readFigure(query: MeasureQuery, figure: FigureSql): Promise<MeasureRow[]> {
  const timed = query.by.some(k => TIME_KEYS.includes(k))
  const plain = query.by.filter(k => !TIME_KEYS.includes(k))
  const columns = [...plain.map((k, n) => `${figure.keys[k]} AS g${n}`), ...(timed ? [`${figure.at} AS at`] : []), `${figure.currency} AS currency`, `${figure.value} AS value`]
  const groups = [...plain.map((_, n) => `g${n}`), ...(timed ? ['at'] : []), 'currency']
  const found = await all<Record<string, unknown>>(`SELECT ${columns.join(', ')} ${figure.from} GROUP BY ${groups.join(', ')}`, ...figure.params)
  const rule = timed ? await dayRule() : null
  const rows = new Map<string, MeasureRow>()
  for (const r of found) {
    const keys: MeasureRow['keys'] = Object.fromEntries(plain.map((k, n) => [k, r[`g${n}`] === null ? NONE : String(r[`g${n}`])]))
    if (rule) {
      const day = operatingDayAt(Number(r.at), rule)
      if (query.by.includes('day')) keys.day = day
      if (query.by.includes('month')) keys.month = day.slice(0, 7) // not-policy: YYYY-MM of a date
    }
    const key = JSON.stringify([keys, r.currency])
    const row = rows.get(key) ?? { keys, value: 0, currency: String(r.currency) }
    row.value += Number(r.value ?? 0)
    rows.set(key, row)
  }
  return [...rows.values()].filter(r => r.value !== 0)
}

/** The production, performance or season an entry is tagged with; null for a scope the tags cannot answer. */
function scopeSql(query: MeasureQuery): { sql: string, params: unknown[] } | null {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (!kind) return { sql: '', params: [] }
  if (kind === 'production') return { sql: ' AND e.production_id = ?', params: [id] }
  if (kind === 'performance') return { sql: ' AND e.performance_id = ?', params: [id] }
  if (kind === 'season') return { sql: ' AND e.production_id IN (SELECT pr.id FROM core_productions pr WHERE pr.season_id = ?)', params: [id] }
  return null
}

const filterSql = (query: MeasureQuery) => query.filter?.key === ACCOUNT_KEY
  ? { sql: ' AND e.account_id IN (SELECT value FROM json_each(?))', params: [JSON.stringify(query.filter.values)] }
  : { sql: '', params: [] }

/** Credits less debits on accounts of a kind, from sealed postings in a span, so income and what is held read positive. */
async function ledger(query: MeasureQuery, how: { kind: 'income' | 'liability', where: string, since: number | null, until: number }): Answer {
  const scope = scopeSql(query)
  if (!scope) return 'unsupported'
  const filter = filterSql(query)
  const since = how.since === null ? '' : ' AND p.occurred_at >= ?'
  return { rows: await readFigure(query, {
    keys: TAGS,
    from: `${ENTRIES} WHERE a.kind = ? AND ${SEALED}${how.where}${since} AND p.occurred_at < ?${scope.sql}${filter.sql}`,
    params: [how.kind, ...(how.since === null ? [] : [how.since]), how.until, ...scope.params, ...filter.params],
    at: 'p.occurred_at',
    value: '-sum(e.amount_minor)',
    currency: 'e.currency',
  }) }
}

/** Income (a sum): what income accounts were credited in the period, refunds taking away. */
export async function income(query: MeasureQuery): Answer {
  const { start, end } = await periodInstants(query)
  return ledger(query, { kind: 'income', where: '', since: start, until: end })
}

/** Deferred income (a level): money held against performances, as it stood at the end of the period. */
export async function deferredIncome(query: MeasureQuery): Answer {
  const { end } = await periodInstants(query)
  return ledger(query, { kind: 'liability', where: ' AND e.performance_id IS NOT NULL', since: null, until: end })
}

/** Every income and liability account, named, for a breakdown's rows and a filter's choices. */
export async function accountKinds(): Promise<{ value: string, label: string }[]> {
  return all<{ value: string, label: string }>("SELECT id AS value, name AS label FROM finance_accounts WHERE kind IN ('income', 'liability') ORDER BY code")
}
