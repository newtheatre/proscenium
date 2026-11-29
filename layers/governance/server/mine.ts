// Your posts (GV-22): the signed-in person's own terms, current and past, with their listing choice.
// A term recorded in error never held office and is left out.
import { all, first, today } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { MyTerm } from '../shared/governance'
import { LAST_DAY } from './terms'

const FROM = `FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id JOIN governance_posts p ON p.id = t.post_id
  LEFT JOIN governance_term_listings l ON l.term_id = t.id`
const MINE = `t.account_id IN (${accountScopeSql('?1')}) AND (e.reason IS NULL OR e.reason <> 'recorded-in-error')`
const NOT_OVER = `coalesce(${LAST_DAY}, '9999-12-31') >= ?2`

type Row = Omit<MyTerm, 'state' | 'showName' | 'answered'> & { showName: number | null }

/** The person's terms, current and upcoming first, then past ones, each newest first. */
export async function myTerms(accountId: string): Promise<MyTerm[]> {
  const on = await today()
  const rows = await all<Row>(
    `SELECT t.id, p.name AS postName, b.name AS bodyName, t.capacity, t.starts_on AS startsOn, ${LAST_DAY} AS lastDay,
        l.show_name AS showName, l.display_name AS displayName, l.bio
      ${FROM} JOIN governance_bodies b ON b.id = p.body_id
      WHERE ${MINE} ORDER BY (${NOT_OVER}) DESC, t.starts_on DESC, t.id`,
    accountId, on,
  )
  return rows.map(({ showName, ...r }) => ({
    ...r,
    showName: !!showName,
    answered: showName !== null,
    state: r.startsOn > on ? 'upcoming' : r.lastDay !== null && r.lastDay < on ? 'ended' : 'in-office',
  }))
}

/** How many terms the person has ever held: My account shows Your posts only to somebody with one. */
export async function countMine(accountId: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(*) AS n ${FROM} WHERE ${MINE}`, accountId))?.n ?? 0
}

/** Current and upcoming terms whose holder has not yet chosen whether to be named (GV-06.1). */
export async function unansweredTerms(accountId: string): Promise<{ id: string, postName: string }[]> {
  return all(`SELECT t.id, p.name AS postName ${FROM} WHERE ${MINE} AND l.term_id IS NULL AND ${NOT_OVER} ORDER BY t.starts_on`, accountId, await today())
}
