// The stage the voting and counting tests share: every Elections route on one handler, members of a
// voting scheme, and an election brought to voting with its candidates decided.
import { afterAll, beforeAll, beforeEach } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/elections/index.get'
import createPost from '../../server/api/elections/index.post'
import electionGet from '../../server/api/elections/[id].get'
import contestsPost from '../../server/api/elections/[id]/contests.post'
import officialsPost from '../../server/api/elections/[id]/officials.post'
import publishPost from '../../server/api/elections/[id]/publish.post'
import extendPost from '../../server/api/elections/[id]/extend.post'
import logGet from '../../server/api/elections/[id]/log.get'
import paperGet from '../../server/api/elections/[id]/paper.get'
import votePost from '../../server/api/elections/[id]/vote.post'
import receiptGet from '../../server/api/elections/receipt.get'
import standPost from '../../server/api/elections/contests/[id]/nominations.post'
import countPost from '../../server/api/elections/contests/[id]/count.post'
import countGet from '../../server/api/elections/contests/[id]/count.get'
import tiePost from '../../server/api/elections/contests/[id]/tie.post'
import decidePost from '../../server/api/elections/nominations/[id]/decide.post'
import answerPost from '../../server/api/elections/nominations/[id]/answer.post'
import withdrawPost from '../../server/api/elections/nominations/[id]/withdraw.post'
import nominatePost from '../../server/api/elections/contests/[id]/nominate.post'
import nomineesGet from '../../server/api/elections/[id]/nominees.get'
import supportersPost from '../../server/api/elections/nominations/[id]/supporters.post'
import mineGet from '../../server/api/elections/nominations/mine.get'
import requestGet from '../../server/api/elections/supporters/[id].get'
import requestAnswer from '../../server/api/elections/supporters/[id]/answer.post'
import deskGet from '../../server/api/elections/[id]/desk/index.get'
import deskPersonGet from '../../server/api/elections/[id]/desk/[account].get'
import handOverPost from '../../server/api/elections/[id]/desk/[account].post'
import votersGet from '../../server/api/elections/[id]/voters.get'
import paperEntryPost from '../../server/api/elections/[id]/paper-entry.post'
import papersPost from '../../server/api/elections/contests/[id]/papers.post'
import tallyPost from '../../server/api/elections/contests/[id]/tally.post'
import declarePost from '../../server/api/elections/[id]/declare.post'
import resultsGet from '../../server/api/elections/[id]/results.get'
import advance from '../../server/tasks/advance-elections'

const handle = server({
  'GET /api/elections': listGet,
  'POST /api/elections': createPost,
  'GET /api/elections/:id': electionGet,
  'POST /api/elections/:id/contests': contestsPost,
  'POST /api/elections/:id/officials': officialsPost,
  'POST /api/elections/:id/publish': publishPost,
  'POST /api/elections/:id/extend': extendPost,
  'GET /api/elections/:id/log': logGet,
  'GET /api/elections/:id/paper': paperGet,
  'POST /api/elections/:id/vote': votePost,
  'GET /api/elections/receipt': receiptGet,
  'POST /api/elections/contests/:id/nominations': standPost,
  'POST /api/elections/contests/:id/count': countPost,
  'GET /api/elections/contests/:id/count': countGet,
  'POST /api/elections/contests/:id/tie': tiePost,
  'POST /api/elections/nominations/:id/decide': decidePost,
  'POST /api/elections/nominations/:id/answer': answerPost,
  'POST /api/elections/nominations/:id/withdraw': withdrawPost,
  'POST /api/elections/contests/:id/nominate': nominatePost,
  'GET /api/elections/:id/nominees': nomineesGet,
  'POST /api/elections/nominations/:id/supporters': supportersPost,
  'GET /api/elections/nominations/mine': mineGet,
  'GET /api/elections/supporters/:id': requestGet,
  'POST /api/elections/supporters/:id/answer': requestAnswer,
  'GET /api/elections/:id/desk': deskGet,
  'GET /api/elections/:id/desk/:account': deskPersonGet,
  'POST /api/elections/:id/desk/:account': handOverPost,
  'GET /api/elections/:id/voters': votersGet,
  'POST /api/elections/:id/paper-entry': paperEntryPost,
  'POST /api/elections/contests/:id/papers': papersPost,
  'POST /api/elections/contests/:id/tally': tallyPost,
  'POST /api/elections/:id/declare': declarePost,
  'GET /api/elections/:id/results': resultsGet,
})
export const NOW = Date.parse('2026-12-01T10:00:00Z')
export const DAY = 86_400_000
export type Actor = ReturnType<typeof person>
export const cast: { manager: Actor, officer: Actor, scheme: string } = { manager: null as unknown as Actor, officer: null as unknown as Actor, scheme: '' }

export async function someone(name: string): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, NOW).run()
  return person([], { accountId: id, name })
}

/** A voting member since last year: membership.voter and membership.holder. */
export async function member(name: string, since = '2025-09-01', activatedAt = NOW - 400 * DAY): Promise<Actor> {
  const actor = await someone(name)
  await env.DB.prepare(`INSERT INTO membership_memberships (id, account_id, scheme_id, realm, state, origin, starts_on, needs_verification, needs_approval, needs_payment, activated_at, created_at, updated_at)
    VALUES (?, ?, ?, 'members', 'active', 'added', ?, 0, 0, 0, ?, ?, ?)`).bind(newId('mshp'), actor.accountId, cast.scheme, since, activatedAt, NOW, NOW).run()
  return actor
}

export async function req<T = any>(method: string, path: string, body?: object, actor: Actor = cast.manager): Promise<{ status: number, body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await handle(new Request(`https://test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }))
  return { status: r.status, body: await r.json() as T }
}
export const run = () => inContext(() => advance(createUnit().view(), { dueAt: nowMs() }) as Promise<void>)
export const at = (offset: number) => setClock(NOW + offset)

/** An election in voting: each contest as given, with valid candidates by these ballot names. */
export async function voting(contests: { body: object, candidates?: string[] }[], extra: object = {}): Promise<{ id: string, contests: string[], candidates: Record<string, string> }> {
  at(0)
  const id = (await req('POST', '/api/elections', { title: 'Committee', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY, ...extra })).body.id as string
  const ids: string[] = []
  for (const contest of contests) ids.push((await req('POST', `/api/elections/${id}/contests`, { candidateRefs: [], ...contest.body })).body.id as string)
  await req('POST', `/api/elections/${id}/officials`, { accountId: cast.officer.accountId, role: 'returning-officer' })
  await req('POST', `/api/elections/${id}/publish`, {}, cast.officer)
  at(8 * DAY + 60_000)
  await run()
  const candidates: Record<string, string> = {}
  for (const [i, contest] of contests.entries()) {
    for (const name of contest.candidates ?? []) {
      const nominationId = (await req('POST', `/api/elections/contests/${ids[i]}/nominations`, { ballotName: name }, await someone(name))).body.id as string
      await req('POST', `/api/elections/nominations/${nominationId}/decide`, { decision: 'valid' }, cast.officer)
      candidates[name] = nominationId
    }
  }
  at(16 * DAY + 60_000)
  await run()
  return { id, contests: ids, candidates }
}

/** Elections and Membership on, London time, a voting scheme, a manager and a returning officer. */
export function useStage(): void {
  beforeAll(async () => {
    await setModule('elections', true)
    await setModule('membership', true)
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
      await unit.commit()
    })
    cast.manager = person(['elections.election.manage', 'elections.election.view'], { accountId: (await someone('Manager')).accountId })
    cast.officer = await someone('Returning officer')
    cast.scheme = newId('msch')
    await env.DB.prepare(`INSERT INTO membership_schemes (id, key, name, side, state, length_rule, renewal_opens_days, grace_days, voting, holder_may_end, position, created_at, updated_at)
      VALUES (?, ?, 'Full member', 'members', 'open', 'indefinite', 30, 0, 1, 1, 1, ?, ?)`).bind(cast.scheme, `full-${cast.scheme.slice(-6)}`, NOW, NOW).run()
  })
  beforeEach(() => {
    resetRateLimits()
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'elections.returning-officer': ['elections.election.run', 'elections.count.view'], 'elections.official': ['elections.election.view'], 'elections.teller': ['elections.register.check-in'] }) })
  })
  afterAll(() => {
    setClock(undefined)
    setAccessProvider(testAccess)
  })
}
