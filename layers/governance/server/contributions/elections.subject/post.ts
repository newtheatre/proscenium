// To elections.subject (GV-18): an electable post. A final result starts each winner's term in the
// unit that makes it final, so a seat clash refuses there, naming the winner and whoever holds the seat.
import { isRefusal, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountLabel } from '#modules/core'
import type { PostRow } from '../../../shared/governance'
import { requireBody } from '../../bodies'
import { listPosts, nextTerm } from '../../services'
import { recordTerm } from '../../terms'

const PREFIX = 'governance.post:'
const ELECTION: Actor = { kind: 'system' }

async function postOf(ref: string): Promise<PostRow | null> {
  if (!ref.startsWith(PREFIX)) return null
  return (await listPosts({ electable: true })).find(p => p.id === ref.slice(PREFIX.length)) ?? null
}
const posted = async (ref: string) => await postOf(ref) ?? refuse('elections.contest.subject', 'That post is no longer electable.', { status: 409 })

interface Result { contestId: string, elected: { accountId: string, order: number }[], termFrom: string | null, termTo: string | null, by: string }

async function startTerm(unit: UnitView, post: PostRow, accountId: string, result: Result): Promise<void> {
  const next = result.termFrom ? null : await nextTerm(post.id)
  try {
    await recordTerm(unit, ELECTION, post, {
      accountId, capacity: 'elected', startsOn: result.termFrom ?? next!.from, endsOn: result.termFrom ? result.termTo ?? undefined : next!.to,
      source: `elections.contest:${result.contestId}`, recordedBy: result.by, skipOwnCheck: true,
    })
  }
  catch (error) {
    if (!isRefusal(error) || error.code !== 'governance.term.seats-full') throw error
    refuse(error.code, `${await accountLabel(accountId)} cannot take a seat as ${post.name}. ${error.reason}`, { status: 409, remedy: 'End the term in the way first, then declare again.' })
  }
}

export default {
  label: 'Committee post',
  async options(search?: string) {
    const needle = search?.toLowerCase()
    const posts = (await listPosts({ electable: true })).filter(p => !needle || p.name.toLowerCase().includes(needle))
    return Promise.all(posts.map(async p => ({ ref: `${PREFIX}${p.id}`, label: `${p.name}, ${(await requireBody(p.bodyId)).name}` })))
  },
  async describe(ref: string) {
    const post = await postOf(ref)
    return post ? { label: post.name, href: `/console/governance/posts/${post.id}` } : null
  },
  seats: async (ref: string) => (await posted(ref)).seats,
  candidateRefs: async (ref: string) => (await posted(ref)).requirements,
  term: async (ref: string) => nextTerm((await posted(ref)).id),
  async apply(unit: UnitView, ref: string, result: Result) {
    const post = await posted(ref)
    for (const winner of [...result.elected].sort((a, b) => a.order - b.order)) await startTerm(unit, post, winner.accountId, result)
  },
}
