// EL-05 and EL-06: standing for election, the returning officer's decision, the re-check at close
// (N1) and candidates seen only once nominations have closed (N8).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import createPost from '../../server/api/elections/index.post'
import contestsPost from '../../server/api/elections/[id]/contests.post'
import officialsPost from '../../server/api/elections/[id]/officials.post'
import officialEnd from '../../server/api/elections/[id]/officials/[official]/end.post'
import publishPost from '../../server/api/elections/[id]/publish.post'
import nominationsGet from '../../server/api/elections/[id]/nominations.get'
import candidatesGet from '../../server/api/elections/[id]/candidates.get'
import standPost from '../../server/api/elections/contests/[id]/nominations.post'
import amendPatch from '../../server/api/elections/nominations/[id].patch'
import decidePost from '../../server/api/elections/nominations/[id]/decide.post'
import minePost from '../../server/api/elections/nominations/mine.get'
import advance from '../../server/tasks/advance-elections'
import mineCount from '../../server/contributions/core.count/mine'

const handle = server({
  'POST /api/elections': createPost,
  'POST /api/elections/:id/contests': contestsPost,
  'POST /api/elections/:id/officials': officialsPost,
  'POST /api/elections/:id/officials/:official/end': officialEnd,
  'POST /api/elections/:id/publish': publishPost,
  'GET /api/elections/:id/nominations': nominationsGet,
  'GET /api/elections/:id/candidates': candidatesGet,
  'POST /api/elections/contests/:id/nominations': standPost,
  'GET /api/elections/nominations/mine': minePost,
  'PATCH /api/elections/nominations/:id': amendPatch,
  'POST /api/elections/nominations/:id/decide': decidePost,
})
const NOW = Date.parse('2026-12-01T10:00:00Z')
const DAY = 86_400_000
type Actor = ReturnType<typeof person>
const ANONYMOUS = { kind: 'anonymous' } as unknown as Actor
let manager: Actor
let officer: Actor

async function someone(name: string, abilities: string[] = []): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, NOW).run()
  return person(abilities, { accountId: id, name })
}
async function req<T = any>(method: string, path: string, body?: object, actor: Actor = manager): Promise<{ status: number, body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem') }
  if (actor.kind !== 'anonymous') headers['x-test-actor'] = JSON.stringify({ ...actor, reassertedAt: nowMs() })
  const r = await handle(new Request(`https://test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }))
  return { status: r.status, body: await r.json() as T }
}
const run = () => inContext(() => advance(createUnit().view(), { dueAt: nowMs() }) as Promise<void>)
const at = (offset: number) => setClock(NOW + offset)
const stateOf = async (id: string) => (await rows<{ state: string, rejection_reason: string | null }>('SELECT state, rejection_reason FROM elections_nominations WHERE id = ?', id))[0]!

/** A published election with one seat contest open for anyone (or as given), in nominations. */
async function open(contest: object = {}, election: object = {}): Promise<{ id: string, contestId: string }> {
  at(0)
  const id = (await req('POST', '/api/elections', {
    title: 'Committee elections', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY, ...election,
  })).body.id as string
  const contestId = (await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Chair', candidateRefs: [], ...contest })).body.id as string
  await req('POST', `/api/elections/${id}/officials`, { accountId: officer.accountId, role: 'returning-officer' })
  expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).status).toBe(200)
  at(8 * DAY + 60_000)
  await run()
  return { id, contestId }
}
const standFor = (contestId: string, actor: Actor, body: object = {}) => req('POST', `/api/elections/contests/${contestId}/nominations`, { ballotName: actor.name, ...body }, actor)
const decide = (nominationId: string, body: object, actor: Actor = officer) => req('POST', `/api/elections/nominations/${nominationId}/decide`, body, actor)
const setSetting = (key: string, value: unknown) => rows('INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, 0) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value))

beforeAll(async () => {
  await setModule('elections', true)
  await setModule('membership', true)
  manager = await someone('Manager', ['elections.election.manage', 'elections.election.view'])
  officer = await someone('Returning officer')
})
beforeEach(() => {
  resetRateLimits()
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'elections.returning-officer': ['elections.election.run'], 'elections.official': ['elections.election.view'] }) })
})
afterAll(() => {
  setClock(undefined)
  setAccessProvider(testAccess)
})

describe('standing for election (EL-05)', () => {
  it('submits a nomination while nominations are open, or waits for supporters where the contest needs them', async () => {
    const { contestId } = await open()
    const kim = await someone('Kim')
    expect((await standFor(contestId, kim, { manifesto: 'More shows.' })).body).toMatchObject({ state: 'submitted' })
    const supported = await open({ proposersNeeded: 1 })
    expect((await standFor(supported.contestId, kim)).body).toMatchObject({ state: 'awaiting-support' })
  })

  it('refuses before nominations open, and the returning officer in their own election', async () => {
    at(0)
    const id = (await req('POST', '/api/elections', { title: 'Later', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id
    const contestId = (await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Chair', candidateRefs: [] })).body.id
    expect((await standFor(contestId, await someone('Early'))).body.code).toBe('elections.nomination.closed')
    const opened = await open()
    expect((await standFor(opened.contestId, officer)).body.code).toBe('elections.official-conflict')
  })

  it('refuses someone who does not meet who may stand, with the reason', async () => {
    const { contestId } = await open({ candidateRefs: ['fact:membership.holder'] })
    const r = await standFor(contestId, await someone('Not a member'))
    expect(r.status).toBe(403)
    expect(r.body.code).toBe('elections.nomination.not-eligible')
  })

  it('takes one live nomination per person per contest, and per election when one-contest is on', async () => {
    const { id, contestId } = await open()
    const second = (await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Treasurer', candidateRefs: [] })).body.id
    const sam = await someone('Sam')
    await standFor(contestId, sam)
    expect((await standFor(contestId, sam)).body.code).toBe('elections.nomination.already')
    await setSetting('elections.nominations.one-contest', true)
    try {
      expect((await standFor(second, sam)).body.code).toBe('elections.nomination.already')
    }
    finally {
      await setSetting('elections.nominations.one-contest', false)
    }
    expect((await standFor(second, sam)).status).toBe(200)
  })

  it('holds a manifesto to the theatre\'s length, and to none when manifestos are off', async () => {
    const { contestId } = await open()
    await setSetting('elections.nominations.manifesto-length', 500)
    try {
      expect((await standFor(contestId, await someone('Long'), { manifesto: 'x'.repeat(501) })).body.fields).toHaveProperty('manifesto')
      await setSetting('elections.nominations.manifesto-length', 0)
      expect((await standFor(contestId, await someone('None'), { manifesto: 'Hello' })).body.code).toBe('elections.nomination.no-manifestos')
    }
    finally {
      await setSetting('elections.nominations.manifesto-length', 3000)
    }
  })

  it('lets the nominee alone correct their ballot name before a decision', async () => {
    const { contestId } = await open()
    const lee = await someone('Lee')
    const nominationId = (await standFor(contestId, lee)).body.id
    expect((await req('PATCH', `/api/elections/nominations/${nominationId}`, { ballotName: 'Lee Smith' }, await someone('Other'))).status).toBe(404)
    expect((await req('PATCH', `/api/elections/nominations/${nominationId}`, { ballotName: 'Lee Smith' }, lee)).status).toBe(200)
    await decide(nominationId, { decision: 'valid' })
    expect((await req('PATCH', `/api/elections/nominations/${nominationId}`, { ballotName: 'Lee' }, lee)).body.code).toBe('elections.nomination.fixed')
  })

  it('counts the person\'s own nominations, so My account shows Your elections only to a nominee (screen 11)', async () => {
    const { contestId } = await open()
    const kit = await someone('Kit')
    expect(await inContext(() => mineCount.value(kit), kit)).toBe(0)
    await standFor(contestId, kit)
    expect(await inContext(() => mineCount.value(kit), kit)).toBe(1)
    expect(await inContext(() => mineCount.value(ANONYMOUS), ANONYMOUS)).toBe(0)
  })
})

describe('deciding nominations (EL-06)', () => {
  it('needs a reason to reject, shows it to the nominee and whoever decides only, and reverses until close', async () => {
    const { id, contestId } = await open()
    const ash = await someone('Ash')
    const nominationId = (await standFor(contestId, ash)).body.id
    expect((await decide(nominationId, { decision: 'rejected' }, manager)).status).toBe(403)
    expect((await decide(nominationId, { decision: 'rejected' })).body.fields).toHaveProperty('reason')
    expect((await decide(nominationId, { decision: 'rejected', reason: 'Not a full member.' })).status).toBe(200)
    expect((await req('GET', '/api/elections/nominations/mine', undefined, ash)).body.nominations[0]).toMatchObject({ state: 'rejected', rejectionReason: 'Not a full member.' })
    expect((await req('GET', `/api/elections/${id}/nominations`)).body.nominations[0]).toMatchObject({ state: 'rejected', rejectionReason: null, name: 'Ash' })
    expect((await req('GET', `/api/elections/${id}/nominations`, undefined, officer)).body.nominations[0].rejectionReason).toBe('Not a full member.')
    expect((await decide(nominationId, { decision: 'valid' })).status).toBe(200)
    at(15 * DAY + 60_000)
    await run()
    expect((await decide(nominationId, { decision: 'rejected', reason: 'Changed my mind.' })).body.code).toBe('elections.nomination.not-submitted')
    expect((await rows('SELECT action FROM elections_log WHERE election_id = ? AND action = \'nomination-decided\'', id)).length).toBe(2)
  })

  it('rejects at close anyone who no longer meets who may stand (N1)', async () => {
    const { id, contestId } = await open({ candidateRefs: ['fact:elections.teller'] })
    const pat = await someone('Pat')
    const teller = (await req('POST', `/api/elections/${id}/officials`, { accountId: pat.accountId, role: 'teller' })).body.id
    const nominationId = (await standFor(contestId, pat)).body.id
    await decide(nominationId, { decision: 'valid' })
    await req('POST', `/api/elections/${id}/officials/${teller}/end`, {})
    at(15 * DAY + 60_000)
    await run()
    expect((await stateOf(nominationId)).state).toBe('rejected')
  })

  it('shows candidates only once nominations close, to the electorate or everyone where results are public (N8)', async () => {
    const { id, contestId } = await open({}, { resultsAudience: 'public' })
    const nominationId = (await standFor(contestId, await someone('Jo'), { manifesto: 'Hello.' })).body.id
    await decide(nominationId, { decision: 'valid' })
    expect((await req('GET', `/api/elections/${id}/candidates`, undefined, ANONYMOUS)).body.contests[0].candidates).toEqual([])
    at(15 * DAY + 60_000)
    await run()
    expect((await req('GET', `/api/elections/${id}/candidates`, undefined, ANONYMOUS)).body.contests[0].candidates).toEqual([{ id: nominationId, ballotName: 'Jo', manifesto: 'Hello.', photo: null }])
    const members = await open()
    expect((await req('GET', `/api/elections/${members.id}/candidates`, undefined, ANONYMOUS)).status).toBe(404)
  })
})
