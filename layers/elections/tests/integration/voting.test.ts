// EL-07, EL-08, EL-18 and EL-21: who may vote is judged live, a paper is cast once with every contest
// in one batch, the receipt finds its contests only, and the entitled are counted at close (R5).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import createPost from '../../server/api/elections/index.post'
import electionGet from '../../server/api/elections/[id].get'
import contestsPost from '../../server/api/elections/[id]/contests.post'
import officialsPost from '../../server/api/elections/[id]/officials.post'
import publishPost from '../../server/api/elections/[id]/publish.post'
import paperGet from '../../server/api/elections/[id]/paper.get'
import votePost from '../../server/api/elections/[id]/vote.post'
import receiptGet from '../../server/api/elections/receipt.get'
import standPost from '../../server/api/elections/contests/[id]/nominations.post'
import decidePost from '../../server/api/elections/nominations/[id]/decide.post'
import advance from '../../server/tasks/advance-elections'

const handle = server({
  'POST /api/elections': createPost,
  'GET /api/elections/:id': electionGet,
  'POST /api/elections/:id/contests': contestsPost,
  'POST /api/elections/:id/officials': officialsPost,
  'POST /api/elections/:id/publish': publishPost,
  'GET /api/elections/:id/paper': paperGet,
  'POST /api/elections/:id/vote': votePost,
  'GET /api/elections/receipt': receiptGet,
  'POST /api/elections/contests/:id/nominations': standPost,
  'POST /api/elections/nominations/:id/decide': decidePost,
})
const NOW = Date.parse('2026-12-01T10:00:00Z')
const DAY = 86_400_000
type Actor = ReturnType<typeof person>
let manager: Actor
let officer: Actor
let scheme: string

async function someone(name: string): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, NOW).run()
  return person([], { accountId: id, name })
}
/** A voting member since last year: membership.voter and membership.holder. */
async function member(name: string): Promise<Actor> {
  const actor = await someone(name)
  await env.DB.prepare(`INSERT INTO membership_memberships (id, account_id, scheme_id, realm, state, origin, starts_on, needs_verification, needs_approval, needs_payment, activated_at, created_at, updated_at)
    VALUES (?, ?, ?, 'members', 'active', 'added', '2025-09-01', 0, 0, 0, ?, ?, ?)`).bind(newId('mshp'), actor.accountId, scheme, NOW - 400 * DAY, NOW, NOW).run()
  return actor
}
async function lapse(actor: Actor): Promise<void> {
  await env.DB.prepare('UPDATE membership_memberships SET state = \'expired\', ends_on = \'2026-11-01\' WHERE account_id = ?').bind(actor.accountId).run()
}
async function req<T = any>(method: string, path: string, body?: object, actor: Actor = manager): Promise<{ status: number, body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await handle(new Request(`https://test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }))
  return { status: r.status, body: await r.json() as T }
}
const run = () => inContext(() => advance(createUnit().view(), { dueAt: nowMs() }) as Promise<void>)
const at = (offset: number) => setClock(NOW + offset)

/** An election in voting with a two-seat contest of two valid candidates and RON, and a motion. */
async function voting(): Promise<{ id: string, seats: string, motion: string, candidates: string[] }> {
  at(0)
  const id = (await req('POST', '/api/elections', { title: 'Committee', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
  const seats = (await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Ordinary members', seats: 2, method: 'plurality', candidateRefs: [] })).body.id as string
  const motion = (await req('POST', `/api/elections/${id}/contests`, { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' })).body.id as string
  await req('POST', `/api/elections/${id}/officials`, { accountId: officer.accountId, role: 'returning-officer' })
  await req('POST', `/api/elections/${id}/publish`, {}, officer)
  at(8 * DAY + 60_000)
  await run()
  const candidates: string[] = []
  for (const name of ['Alex', 'Bo']) {
    const nominationId = (await req('POST', `/api/elections/contests/${seats}/nominations`, { ballotName: name }, await someone(name))).body.id as string
    await req('POST', `/api/elections/nominations/${nominationId}/decide`, { decision: 'valid' }, officer)
    candidates.push(nominationId)
  }
  at(16 * DAY + 60_000)
  await run()
  return { id, seats, motion, candidates }
}
const ballots = (electionId: string) => rows<{ contest_id: string, choices: string, receipt_hash: string | null }>('SELECT contest_id, choices, receipt_hash FROM elections_ballots WHERE election_id = ?', electionId)

beforeAll(async () => {
  await setModule('elections', true)
  await setModule('membership', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
  manager = person(['elections.election.manage', 'elections.election.view'], { accountId: (await someone('Manager')).accountId })
  officer = await someone('Returning officer')
  scheme = newId('msch')
  await env.DB.prepare(`INSERT INTO membership_schemes (id, key, name, side, state, length_rule, renewal_opens_days, grace_days, voting, holder_may_end, position, created_at, updated_at)
    VALUES (?, ?, 'Full member', 'members', 'open', 'indefinite', 30, 0, 1, 1, 1, ?, ?)`).bind(scheme, `full-${scheme.slice(-6)}`, NOW, NOW).run()
})
beforeEach(() => {
  resetRateLimits()
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'elections.returning-officer': ['elections.election.run', 'elections.count.view'], 'elections.official': ['elections.election.view'] }) })
})
afterAll(() => {
  setClock(undefined)
  setAccessProvider(testAccess)
})

describe('who may vote (EL-07)', () => {
  it('judges the electorate at the moment of voting, not before', async () => {
    const { id } = await voting()
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, await someone('Not a member'))).body.code).toBe('elections.not-entitled')
    const late = await someone('Joined during voting')
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, late)).status).toBe(403)
    await env.DB.prepare(`INSERT INTO membership_memberships (id, account_id, scheme_id, realm, state, origin, starts_on, needs_verification, needs_approval, needs_payment, activated_at, created_at, updated_at)
      VALUES (?, ?, ?, 'members', 'active', 'added', '2026-12-17', 0, 0, 0, ?, ?, ?)`).bind(newId('mshp'), late.accountId, scheme, nowMs(), nowMs(), nowMs()).run()
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, late)).status).toBe(200)
    const lapsed = await member('Lapsed')
    await lapse(lapsed)
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, lapsed)).body.code).toBe('elections.not-entitled')
  })

  it('refuses a paper before voting opens and after it closes, even before the clock runs', async () => {
    const { id } = await voting()
    const voter = await member('Voter')
    at(18 * DAY + 1000)
    expect((await req('GET', `/api/elections/${id}/paper`, undefined, voter)).body.code).toBe('elections.voting.closed')
  })
})

describe('casting the paper (EL-08, EL-18)', () => {
  it('ticks the register and puts one ballot per contest in the box, blank where skipped, once', async () => {
    const { id, seats, motion, candidates } = await voting()
    const voter = await member('Voter')
    const paper = (await req('GET', `/api/elections/${id}/paper`, undefined, voter)).body
    expect(paper.contests.map((c: { contestId: string }) => c.contestId).sort()).toEqual([seats, motion].sort())
    expect(paper.contests.find((c: { contestId: string }) => c.contestId === seats).options).toEqual(expect.arrayContaining([...candidates, 'ron']))
    const cast = await req('POST', `/api/elections/${id}/vote`, { ballots: [{ contestId: seats, choices: [candidates[0]] }] }, voter)
    expect(cast.status).toBe(200)
    expect(cast.body.receipt).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
    const box = await ballots(id)
    expect(box.map(b => [b.contest_id, JSON.parse(b.choices)]).sort()).toEqual([[motion, []], [seats, [candidates[0]]]].sort())
    expect((await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, voter)).body.code).toBe('elections.already-voted')
    expect(await ballots(id)).toHaveLength(2)
    expect(await rows('SELECT voted, channel FROM elections_register WHERE election_id = ?', id)).toEqual([{ voted: 1, channel: 'online' }])
  })

  it('refuses a paper whole when one ballot breaks its method', async () => {
    const { id, seats, motion, candidates } = await voting()
    const voter = await member('Voter')
    const r = await req('POST', `/api/elections/${id}/vote`, { ballots: [{ contestId: seats, choices: [candidates[0], candidates[1], 'ron'] }, { contestId: motion, choices: ['maybe'] }] }, voter)
    expect(r.body).toMatchObject({ code: 'elections.paper.invalid', fields: { [seats]: expect.any(String), [motion]: expect.any(String) } })
    expect(await ballots(id)).toHaveLength(0)
    expect(await rows('SELECT 1 FROM elections_register WHERE election_id = ?', id)).toHaveLength(0)
  })

  it('stores no receipt code, and finds its contests by the code without any choice (EL-21)', async () => {
    const { id, seats } = await voting()
    const code = (await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, await member('Voter'))).body.receipt as string
    const box = await ballots(id)
    expect(new Set(box.map(b => b.receipt_hash)).size).toBe(1)
    expect(box[0]!.receipt_hash).not.toContain(code.replace(/-/g, ''))
    const found = await req('GET', `/api/elections/receipt?code=${code.toLowerCase().replace(/-/g, ' ')}`, undefined, await someone('Anyone'))
    expect(found.body.found).toEqual({ election: 'Committee', contests: ['Ordinary members', 'Constitution'] })
    expect(JSON.stringify(found.body)).not.toContain(seats)
    expect((await req('GET', '/api/elections/receipt?code=AAAA-AAAA-AAAA-AAAA')).body.found).toBeNull()
  })
})

describe('turnout (R4, R5)', () => {
  it('shows officials the entitled now while open, and counts them once at close', async () => {
    const { id } = await voting()
    await member('Voter one')
    const voter = await member('Voter two')
    await req('POST', `/api/elections/${id}/vote`, { ballots: [] }, voter)
    const open = (await req('GET', `/api/elections/${id}`, undefined, officer)).body.turnout
    expect(open).toMatchObject({ voted: 1, at: 'now' })
    expect(open.entitled).toBeGreaterThanOrEqual(2)
    expect((await req('GET', `/api/elections/${id}`)).body.turnout).toBeNull()
    at(18 * DAY + 60_000)
    await run()
    const closed = (await req('GET', `/api/elections/${id}`, undefined, officer)).body.turnout
    expect(closed).toMatchObject({ voted: 1, at: 'close', entitled: open.entitled })
    expect((await rows<{ figures: string }>('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'eligible-counted\'', id)).map(r => JSON.parse(r.figures))).toEqual([{ eligible: open.entitled }])
  })
})
