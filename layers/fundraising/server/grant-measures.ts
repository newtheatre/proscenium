// Grant figures (FR-52, part 4): amounts asked and awarded and counts decided, on the day each was
// recorded, by production or month; what was received comes from the ledger alone (M7).
import { all, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { balances, rangeOf } from '#modules/finance'

export const GRANT_ABILITY = 'fundraising.grant.view'
export const GRANT_KEYS: Breakdown[] = ['production', 'month']
const NONE = 'none'

type Dated = 'submitted_on' | 'decided_on'
const keyOf = (key: Breakdown, day: Dated) => key === 'month' ? `substr(g.${day}, 1, 7)` : 'g.production_id' // not-policy: YYYY-MM of a date

function within(query: MeasureQuery): { sql: string, params: unknown[] } | null {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (!kind) return { sql: '', params: [] }
  if (kind === 'production') return { sql: ' AND g.production_id = ?', params: [id] }
  if (kind === 'season') return { sql: ' AND g.production_id IN (SELECT id FROM core_productions WHERE season_id = ?)', params: [id] }
  return null
}

/** One row per group of the asked keys (and currency, for money) of applications dated in the period. */
export async function grantFigure(query: MeasureQuery, figure: { day: Dated, states: string[], value: string, money: boolean }): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const scope = within(query)
  if (!scope) return 'unsupported'
  const groups = [...query.by.map((k, i) => `${keyOf(k, figure.day)} AS g${i}`), ...(figure.money ? ['g.currency AS currency'] : [])]
  const by = [...query.by.map((_, i) => `g${i}`), ...(figure.money ? ['currency'] : [])]
  const rows = await all<Record<string, unknown>>(
    `SELECT ${[...groups, `${figure.value} AS value`].join(', ')} FROM fundraising_grant_applications g
      WHERE g.${figure.day} BETWEEN ? AND ? AND g.state IN (SELECT value FROM json_each(?))${scope.sql}
      ${by.length ? `GROUP BY ${by.join(', ')}` : ''}`, query.from, query.to, JSON.stringify(figure.states), ...scope.params)
  return {
    rows: rows.map(r => ({
      keys: Object.fromEntries(query.by.map((k, i) => [k, r[`g${i}`] === null ? NONE : String(r[`g${i}`])])),
      value: Number(r.value ?? 0),
      ...(figure.money ? { currency: String(r.currency) } : {}),
    })),
  }
}

/** M7: payments from funders credited to grant income in the period, by currency, for a production or all. */
export const grantsReceived = (query: MeasureQuery) => ledgerIncome(query, 'fundraising.grant-income')

/** What a Fundraising income account was credited in the period, by currency, for a production or all. */
export async function ledgerIncome(query: MeasureQuery, systemKey: string): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (kind && kind !== 'production') return 'unsupported'
  const { startsAt, endsAt } = await rangeOf(query.from, query.to)
  const totals = new Map<string, number>()
  for (const b of await balances({ systemKeys: [systemKey], from: startsAt, to: endsAt, ...(id ? { productionId: id } : {}) }))
    totals.set(b.currency, (totals.get(b.currency) ?? 0) - b.balanceMinor)
  return { rows: [...totals].map(([currency, value]) => ({ keys: {}, value, currency })) }
}
