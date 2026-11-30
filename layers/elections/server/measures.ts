// Turnout for Reports (EL-33; part 5, core.measure): each election counts in the period its voting
// closes in, by election or by month. A row from fewer ballots than the minimum group is refused whole.
import { all, theatreTimeZone, useSetting, type MeasureQuery, type MeasureRow } from '#kit'
import { localDateOf } from '#kit/clock'
import { dayBounds } from '#modules/core'
import { ELECTION_COLUMNS, electionRow } from './elections'
import type { ElectionRow } from './elections'
import { entitledAccounts } from './entitled'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
interface Figure { election: ElectionRow, value: number }

const month = (date: string) => date.slice(0, 7) // not-policy: the YYYY-MM of an ISO date

/** Elections whose voting closes in the period, once voting has opened, with what each one counts. */
async function figures(query: MeasureQuery, value: (e: ElectionRow) => Promise<number>): Promise<Figure[] | null> {
  if (query.scope) return null
  const [from, to] = await Promise.all([dayBounds(query.from), dayBounds(query.to)])
  const found = await all<Parameters<typeof electionRow>[0]>(`SELECT ${ELECTION_COLUMNS} FROM elections_elections e
    WHERE e.state IN ('voting', 'closed', 'declared', 'final') AND e.voting_closes_at >= ?1 AND e.voting_closes_at < ?2 ORDER BY e.voting_closes_at, e.id`, from.start, to.end)
  return Promise.all(found.map(electionRow).map(async election => ({ election, value: await value(election) })))
}

/** Rows by election, by month, or one total; never a row for an empty period. */
async function grouped(query: MeasureQuery, list: Figure[]): Promise<MeasureRow[]> {
  if (!list.length) return []
  if (query.by.includes('elections.election')) return list.map(f => ({ keys: { 'elections.election': f.election.id }, value: f.value }))
  if (!query.by.includes('month')) return [{ keys: {}, value: list.reduce((sum, f) => sum + f.value, 0) }]
  const zone = await theatreTimeZone()
  const months = new Map<string, number>()
  for (const f of list) {
    const key = month(localDateOf(f.election.votingClosesAt, zone))
    months.set(key, (months.get(key) ?? 0) + f.value)
  }
  return [...months].map(([key, value]) => ({ keys: { month: key }, value }))
}

/** Papers cast (in person and online), refused whole when any row is from fewer than the minimum group. */
export async function ballotsCast(query: MeasureQuery): Answer {
  const list = await figures(query, async e => (await all<{ n: number }>('SELECT count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1', e.id))[0]?.n ?? 0)
  if (!list) return 'unsupported'
  const rows = await grouped(query, list)
  const least = await useSetting('elections.secrecy.minimum-group') as number
  return rows.some(r => r.value < least) ? 'unsupported' : { rows }
}

/** Those entitled: now while voting is open, as counted at close after (R5). */
export async function eligibleVoters(query: MeasureQuery): Answer {
  const list = await figures(query, async e => e.eligibleAtClose ?? (await entitledAccounts(e)).size)
  return list ? { rows: await grouped(query, list) } : 'unsupported'
}
