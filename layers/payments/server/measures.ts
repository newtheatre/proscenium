// Payments' figures for Reports (REP-20, core.measure): money taken and refunds paid, by the way it was
// paid (a payment-method account) and the till, on the operating day it moved. Payments knows no
// production, so a scope is unsupported; Box office and Finance answer per show.
import { all, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { NO_KEY, periodInstants, readFigure } from '#modules/finance'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>

export const METHOD_KEY = 'payments.method-account'
export const TILL_KEY = 'payments.till'
export const MONEY_KEYS: Breakdown[] = ['day', 'month', METHOD_KEY, TILL_KEY]
export const MONEY_FILTERS: Breakdown[] = [METHOD_KEY, TILL_KEY]

const TILL_OF = (session: string) => `(SELECT s.point_label FROM payments_sessions s WHERE s.id = ${session})`
const FILTER_COLUMN = (session: string): Record<string, string> => ({ [METHOD_KEY]: 't.provider_account_id', [TILL_KEY]: `coalesce(${TILL_OF(session)}, '${NO_KEY}')` })

/** One figure over attempts that succeeded or refunds that went back, in the period's operating days. */
async function moved(query: MeasureQuery, how: { rows: string, session: string, at: string, amount: string }): Answer {
  if (query.scope) return 'unsupported'
  const { start, end } = await periodInstants(query)
  const filter = query.filter ? ` AND ${FILTER_COLUMN(how.session)[query.filter.key]} IN (SELECT value FROM json_each(?))` : ''
  return { rows: await readFigure(query, {
    keys: { [METHOD_KEY]: 't.provider_account_id', [TILL_KEY]: TILL_OF(how.session) },
    from: `${how.rows} AND ${how.at} >= ? AND ${how.at} < ?${filter}`,
    params: [start, end, ...(query.filter ? [JSON.stringify(query.filter.values)] : [])],
    at: how.at,
    value: `sum(${how.amount})`,
    currency: 'i.currency',
  }) }
}

/** Takings (a sum): every payment that succeeded, at the moment it was answered. */
export const takings = (query: MeasureQuery): Answer => moved(query, {
  rows: "FROM payments_attempts t JOIN payments_intents i ON i.id = t.intent_id WHERE t.state = 'succeeded'",
  session: 'i.session_id',
  at: 'coalesce(t.answered_at, t.started_at)',
  amount: 't.amount_minor',
})

/** Refunds paid (a sum): refunds that went back, by the payment they went back to. */
export const refundsPaid = (query: MeasureQuery): Answer => moved(query, {
  rows: "FROM payments_refunds r JOIN payments_attempts t ON t.id = r.attempt_id JOIN payments_intents i ON i.id = t.intent_id WHERE r.state = 'succeeded'",
  session: 'r.session_id',
  at: 'r.updated_at',
  amount: 'r.amount_minor',
})

/** Every payment-method account, named. */
export const methodAccounts = () => all<{ value: string, label: string }>('SELECT id AS value, label FROM payments_provider_accounts ORDER BY label, id')

/** Every till by the name it was opened under, and online payments, which have none. */
export async function tills(noTill: string): Promise<{ value: string, label: string }[]> {
  const named = await all<{ value: string }>('SELECT DISTINCT point_label AS value FROM payments_sessions ORDER BY point_label')
  return [...named.map(t => ({ value: t.value, label: t.value })), { value: NO_KEY, label: noTill }]
}
