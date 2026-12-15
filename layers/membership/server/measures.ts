// Membership's figures (Reports REP-22, absorbing MEM-50). Holders is a level on the period's last day;
// joiners, renewals and lapses count memberships that started or ran out within the period.
import { sql, type SQL } from 'drizzle-orm'
import { instantOfLocal, previousDate } from '#kit/clock'
import { theatreTimeZone, today, useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'

export const SCHEME: Breakdown = 'membership.scheme'
export const FLOW_KEYS: Breakdown[] = ['day', 'month', SCHEME]
const MAX_MONTHS = 36 // not-policy: holders by month reads once per month, so a long period is refused
const HELD = sql`m.activated_at IS NOT NULL AND m.state IN ('active', 'ended')`
const MONTH = (column: SQL) => sql`substr(${column}, 1, 7)` // not-policy: YYYY-MM of a YYYY-MM-DD date

async function grouped(query: MeasureQuery, keyOf: Record<string, SQL>, where: SQL, value: SQL): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  if (query.scope) return 'unsupported'
  const filter = query.filter ? sql`AND ${keyOf[query.filter.key]!} IN (SELECT value FROM json_each(${JSON.stringify(query.filter.values)}))` : sql``
  const groups = query.by.map((k, i) => sql`${keyOf[k]!} AS ${sql.raw(`g${i}`)}`)
  const rows = await useDb().all<Record<string, unknown>>(sql`
    SELECT ${sql.join([...groups, sql`${value} AS value`], sql`, `)} FROM membership_memberships m
    WHERE ${where} ${filter}
    ${query.by.length ? sql`GROUP BY ${sql.join(query.by.map((_, i) => sql.raw(`g${i}`)), sql`, `)}` : sql``}`)
  return { rows: rows.map(r => ({ keys: Object.fromEntries(query.by.map((k, i) => [k, String(r[`g${i}`])])), value: Number(r.value) })) }
}

async function heldOn(day: string, query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const endOfDay = instantOfLocal(previousDate(day, -1), '00:00', await theatreTimeZone())
  const held = sql`${HELD} AND m.starts_on <= ${day} AND (m.ends_on IS NULL OR m.ends_on >= ${day}) AND (m.state = 'active' OR m.ended_at >= ${endOfDay})`
  return grouped({ ...query, by: query.by.filter(k => k !== 'month') }, { [SCHEME]: sql`m.scheme_id` }, held, sql`count(DISTINCT m.account_id)`)
}

/** The last day of each month the period touches, the period's own last day for its last month. */
function monthEnds(from: string, to: string): string[] {
  const out: string[] = []
  for (let month = from.slice(0, 7); month <= to.slice(0, 7);) { // not-policy: YYYY-MM
    const [y, m] = month.split('-').map(Number) as [number, number]
    const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7) // not-policy: YYYY-MM
    const last = previousDate(`${next}-01`)
    out.push(last < to ? last : to)
    month = next
  }
  return out
}

/** People holding a membership on the period's last day (or each month's), by scheme when asked; one ended early counts until it ended. */
export async function holders(query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  if (!query.by.includes('month')) return heldOn(query.to, query)
  const ends = monthEnds(query.from, query.to)
  if (ends.length > MAX_MONTHS) return 'unsupported'
  const rows: MeasureRow[] = []
  for (const day of ends) {
    const answer = await heldOn(day, query)
    if (answer === 'unsupported') return answer
    rows.push(...answer.rows.map(r => ({ ...r, keys: { ...r.keys, month: day.slice(0, 7) } }))) // not-policy: YYYY-MM
  }
  return { rows }
}

/** Memberships that started in the period, first ones (joiners) or renewals of an earlier one. */
export function started(query: MeasureQuery, renewal: boolean) {
  const where = sql`${HELD} AND m.renews_id IS ${renewal ? sql`NOT NULL` : sql`NULL`} AND m.starts_on BETWEEN ${query.from} AND ${query.to}`
  return grouped(query, { day: sql`m.starts_on`, month: MONTH(sql`m.starts_on`), [SCHEME]: sql`m.scheme_id` }, where, sql`count(*)`)
}

/** Memberships that ran out in the period and that nothing renewed: lapses, keyed to their last day. */
export async function lapsed(query: MeasureQuery) {
  const where = sql`${HELD} AND m.state = 'active' AND m.ends_on BETWEEN ${query.from} AND ${query.to} AND m.ends_on < ${await today()}
    AND NOT EXISTS (SELECT 1 FROM membership_memberships r WHERE r.renews_id = m.id AND r.activated_at IS NOT NULL)`
  return grouped(query, { day: sql`m.ends_on`, month: MONTH(sql`m.ends_on`), [SCHEME]: sql`m.scheme_id` }, where, sql`count(*)`)
}
