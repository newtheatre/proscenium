// The console's Committee and Body screens (part 5): each body's posts in order, with who holds each
// now, until when, whether they are named publicly, and how many seats are empty.
import { can } from '#kit'
import type { Actor } from '#kit'
import type { BodyRow, Capacity, PostRow } from '../shared/governance'
import { listBodies, requireBody } from './bodies'
import { listPostRows } from './posts'
import { currentTerms } from './services'

export interface Holder { termId: string, name: string, capacity: Capacity, startsOn: string, lastDay: string | null, showName: boolean }
export interface CommitteePost { post: PostRow, holders: Holder[], vacancies: number }
export interface CommitteeBody { body: BodyRow, posts: CommitteePost[], mayEditPosts: boolean, mayManageTerms: boolean }

async function bodyView(actor: Actor, body: BodyRow): Promise<CommitteeBody> {
  const ref = ['governance.body', body.id] as const
  const [posts, terms, edit, manage] = await Promise.all([
    listPostRows({ bodyId: body.id }), currentTerms({ bodyId: body.id }), can(actor, 'governance.post.manage', ref), can(actor, 'governance.term.manage', ref),
  ])
  return {
    body,
    mayEditPosts: edit.allowed,
    mayManageTerms: manage.allowed,
    posts: posts.map((post) => {
      const mine = terms.filter(t => t.postId === post.id)
      const holders = mine.map(t => ({ termId: t.termId, name: t.name, capacity: t.capacity, startsOn: t.startsOn, lastDay: t.lastDay, showName: t.showName }))
      return { post, holders, vacancies: post.archived ? 0 : Math.max(0, post.seats - new Set(mine.map(t => t.accountId)).size) }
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
