// The console's Committee screen (part 5): each body's posts in order, with who holds each now, until
// when, whether they chose not to be named publicly, who takes over next, and how many seats are empty.
import { all, can, today, useSetting } from '#kit'
import type { Actor } from '#kit'
import { accountLabel, canonicalAccount } from '#modules/core'
import type { BodyRow, Capacity, PostRow } from '../shared/governance'
import { listBodies, requireBody } from './bodies'
import { listPostRows } from './posts'
import { currentTerms } from './services'
import { LAST_DAY } from './terms'

/**
 * `hidden` only where the holder chose not to be named. `notListed` where they have not answered and
 * new terms start unnamed (listing default "hidden"), so the public page leaves them out (ruling 16).
 */
export interface Holder { termId: string, name: string, capacity: Capacity, startsOn: string, lastDay: string | null, showName: boolean, hidden: boolean, notListed: boolean }
export interface Incoming { termId: string, name: string, startsOn: string }
export interface CommitteePost { post: PostRow, holders: Holder[], vacancies: number, incoming: Incoming[] }

/** Terms of a body's posts that start after today and are not ended before they begin, soonest first. */
async function incomingTerms(bodyId: string): Promise<(Incoming & { postId: string })[]> {
  const rows = await all<{ termId: string, postId: string, accountId: string, startsOn: string, displayName: string | null }>(
    `SELECT t.id AS termId, t.post_id AS postId, t.account_id AS accountId, t.starts_on AS startsOn, l.display_name AS displayName
      FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id LEFT JOIN governance_term_ends e ON e.term_id = t.id
        LEFT JOIN governance_term_listings l ON l.term_id = t.id
      WHERE p.body_id = ?1 AND t.starts_on > ?2 AND coalesce(${LAST_DAY}, '9999-12-31') >= t.starts_on
      ORDER BY t.starts_on, t.id`,
    bodyId, await today(),
  )
  return Promise.all(rows.map(async ({ accountId, displayName, ...r }) => ({ ...r, name: displayName ?? await accountLabel(await canonicalAccount(accountId)) })))
}
export interface CommitteeBody { body: BodyRow, posts: CommitteePost[], mayEditPosts: boolean, mayManageTerms: boolean }

async function bodyView(actor: Actor, body: BodyRow): Promise<CommitteeBody> {
  const ref = ['governance.body', body.id] as const
  const [posts, terms, incoming, edit, manage, listing] = await Promise.all([
    listPostRows({ bodyId: body.id }), currentTerms({ bodyId: body.id }), incomingTerms(body.id), can(actor, 'governance.post.manage', ref), can(actor, 'governance.term.manage', ref),
    useSetting('governance.committee.listing-default'),
  ])
  return {
    body,
    mayEditPosts: edit.allowed,
    mayManageTerms: manage.allowed,
    posts: posts.map((post) => {
      const mine = terms.filter(t => t.postId === post.id)
      const holders = mine.map(t => ({ termId: t.termId, name: t.name, capacity: t.capacity, startsOn: t.startsOn, lastDay: t.lastDay, showName: t.showName, hidden: t.answered && !t.showName, notListed: !t.answered && listing === 'hidden' }))
      const next = incoming.filter(t => t.postId === post.id).map(({ postId: _, ...t }) => t)
      return { post, holders, incoming: next, vacancies: post.archived ? 0 : Math.max(0, post.seats - new Set(mine.map(t => t.accountId)).size) }
    }),
  }
}

/** Every live body the reader may see, or one body (archived or not), with its posts, holders and what the reader may change. */
export async function committeeView(actor: Actor, bodyId?: string): Promise<CommitteeBody[]> {
  if (bodyId) return [await bodyView(actor, await requireBody(bodyId))]
  const live = (await listBodies()).filter(b => !b.archived)
  const seen = await Promise.all(live.map(b => can(actor, 'governance.term.view', ['governance.body', b.id])))
  return Promise.all(live.filter((_, i) => seen[i]!.allowed).map(b => bodyView(actor, b)))
}
