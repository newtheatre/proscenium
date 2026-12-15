// What other modules may import as #modules/governance (part 4, R3-09): live posts, the dates a post's
// next term would take, who holds office now with their listing choice, and a person's open actions.
import { all, today, useSetting } from '#kit'
import { accountLabel, canonicalAccount } from '#modules/core'
import type { Capacity, PostRow } from '../shared/governance'
import { listPostRows, requirePost } from './posts'
import { addDays, defaultEnd } from './term-dates'
import { LAST_DAY } from './terms'

export type { ActionRow, PostRow } from '../shared/governance'
export { openActions } from './actions/rows'

/** Live posts, in body then constitution order: an Elections subject or an audience picker. */
export async function listPosts(options: { body?: string, electable?: boolean } = {}): Promise<PostRow[]> {
  return (await listPostRows({ bodyId: options.body, electable: options.electable })).filter(p => !p.archived)
}

/**
 * The dates the next term of a post would take: for a year-end post, the coming committee year; for
 * any other, from the day after the latest current term (today, if vacant or open), with its rule.
 */
export async function nextTerm(postId: string): Promise<{ from: string, to: string | null }> {
  const post = await requirePost(postId)
  const on = await today()
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  let from = on
  if (post.termRule === 'year_end' && yearEnd) from = addDays(defaultEnd(post, on, yearEnd)!, 1)
  else {
    const latest = await all<{ last: string | null }>(`SELECT ${LAST_DAY} AS last FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id
      WHERE t.post_id = ? AND t.starts_on <= ? AND coalesce(${LAST_DAY}, '9999-12-31') >= ?`, post.id, on, on)
    // An open-ended term has no next one; its post's next term would start today.
    const last = latest.some(r => r.last === null) ? undefined : latest.map(r => r.last!).sort().at(-1)
    if (last) from = addDays(last, 1)
  }
  return { from, to: defaultEnd(post, from, yearEnd) }
}

export interface CurrentTerm {
  termId: string
  postId: string
  accountId: string
  capacity: Capacity
  startsOn: string
  lastDay: string | null
  /** The holder agreed to be named publicly (T8). */
  showName: boolean
  /** The holder has answered how they are shown, either way; under "ask" most have not. */
  answered: boolean
  /** The listing's name, or the account's own; for staff and the public page only when showName. */
  name: string
  bio: string | null
}

/** Holders in office today of one post, or of every post of one body, in post order. */
export async function currentTerms(scope: { postId: string } | { bodyId: string }): Promise<CurrentTerm[]> {
  const on = await today()
  const where = 'postId' in scope ? 't.post_id = ?2' : 'p.body_id = ?2'
  const rows = await all<Omit<CurrentTerm, 'showName' | 'name'> & { showName: number | null, displayName: string | null }>(
    `SELECT t.id AS termId, t.post_id AS postId, t.account_id AS accountId, t.capacity, t.starts_on AS startsOn, ${LAST_DAY} AS lastDay,
        l.show_name AS showName, l.display_name AS displayName, l.bio
      FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id JOIN governance_posts p ON p.id = t.post_id
        LEFT JOIN governance_term_listings l ON l.term_id = t.id
      WHERE ${where} AND t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1
      ORDER BY p.sort_order, t.starts_on, t.id`,
    on, 'postId' in scope ? scope.postId : scope.bodyId,
  )
  return Promise.all(rows.map(async ({ showName, displayName, ...r }) => {
    const accountId = await canonicalAccount(r.accountId)
    return { ...r, accountId, showName: !!showName, answered: showName !== null, name: displayName ?? await accountLabel(accountId) }
  }))
}
