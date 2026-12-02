// GV-20: what health, the home cards and the figures count, each worked out for today from terms,
// documents and reports as they stand, since none of their past states is kept.
import { all, first, requirements, today, useSetting } from '#kit'
import { previousDate } from '#kit/clock'
import { accountScopeSql } from '#kit/accounts'
import { listBodies } from './bodies'
import { officeHolders, postsHeldSql } from './office'
import { bodyOutOfDate } from './public'
import { LAST_DAY } from './terms'
import { nextTerms } from './handover/packs'

const DAY = 86_400 // not-policy: seconds in a day
const OPEN_FEEDBACK = ['new', 'acknowledged', 'forwarded']

/** Live posts of live bodies with fewer holders in office today than seats. */
export async function vacantPosts(): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM governance_posts p JOIN governance_bodies b ON b.id = p.body_id
    WHERE p.archived_at IS NULL AND b.archived_at IS NULL AND p.seats > (SELECT count(DISTINCT t.account_id) FROM governance_terms t
      LEFT JOIN governance_term_ends e ON e.term_id = t.id WHERE t.post_id = p.id AND t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1)`, await today())
  return row?.n ?? 0
}

/** The last day of the review warning from today: a document reviewed by then is due. */
async function dueBy(): Promise<string> {
  return previousDate(await today(), -Math.round(await useSetting('governance.documents.due-warning') as number / DAY))
}

/** Documents in force past their review date (lapsed), or due within the warning, by kind. */
export async function documentsByKind(which: 'lapsed' | 'due'): Promise<{ kind: string, n: number }[]> {
  const on = await today()
  const [range, params] = which === 'lapsed' ? ['next_review_on < ?', [on]] : ['next_review_on >= ? AND next_review_on <= ?', [on, await dueBy()]]
  return all<{ kind: string, n: number }>(`SELECT kind, count(*) AS n FROM governance_documents WHERE retired_at IS NULL AND ${range} GROUP BY kind ORDER BY kind`, ...params)
}

/** Documents lapsed or due that are an account's: named as owner, or owned by a post it holds today. */
export async function documentsDueFor(accountId: string): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM governance_documents WHERE retired_at IS NULL AND next_review_on <= ?3
    AND (owner_account_id IN (${accountScopeSql('?1')}) OR owner_post_id IN (${postsHeldSql('?1', '?2')}))`, accountId, await today(), await dueBy())
  return row?.n ?? 0
}

export async function feedbackCount(states: string[]): Promise<number> {
  return (await first<{ n: number }>('SELECT count(*) AS n FROM governance_feedback WHERE state IN (SELECT value FROM json_each(?))', JSON.stringify(states)))?.n ?? 0
}
export const openFeedback = () => feedbackCount(OPEN_FEEDBACK)

/** Packs waiting on an account: its own still open as outgoing holder, or one ready for a post it takes on. */
export async function handoversFor(accountId: string): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM governance_handover_packs h WHERE (h.state = 'open' AND h.outgoing_account_id IN (${accountScopeSql('?1')}))
    OR (h.state = 'ready' AND EXISTS (SELECT 1 ${nextTerms('h.post_id', 'h.year_from', '?2')} AND t.account_id IN (${accountScopeSql('?1')})))`, accountId, await today())
  return row?.n ?? 0
}

/** Listed, live bodies whose public list may be out of date (GV-05.3). */
export async function outOfDateBodies(): Promise<string[]> {
  const on = await today()
  const bodies = (await listBodies()).filter(b => b.listed && !b.archived)
  const stale = await Promise.all(bodies.map(b => bodyOutOfDate(b.id, on)))
  return bodies.filter((_, i) => stale[i]).map(b => b.name)
}

/** Holders in office today who no longer meet one of their post's requirements, one per holder and post. */
export async function unmetHolders(): Promise<number> {
  const posts = await all<{ id: string, requirements: string }>('SELECT id, requirements FROM governance_posts WHERE archived_at IS NULL AND requirements <> \'[]\'')
  let n = 0
  for (const post of posts) {
    const holders = await officeHolders({ post: post.id })
    if (!holders.length) continue
    const answers = await requirements.check({ accounts: holders, refs: JSON.parse(post.requirements) as string[], whenUnavailable: 'met' })
    n += new Set(answers.filter(a => a.verdict === 'not-met' && !a.notAllowed).map(a => a.account)).size
  }
  return n
}
