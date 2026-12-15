// EL-01 to EL-04: switching Elections on, a draft with its timetable and contests, appointing the
// returning officer, publishing the notice, and the clock moving the election through its stages.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, keptOff, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import listGet from '../../server/api/elections/index.get'
import createPost from '../../server/api/elections/index.post'
import electionGet from '../../server/api/elections/[id].get'
import electionPatch from '../../server/api/elections/[id].patch'
import contestsPost from '../../server/api/elections/[id]/contests.post'
import officialsPost from '../../server/api/elections/[id]/officials.post'
import officialEnd from '../../server/api/elections/[id]/officials/[official]/end.post'
import publishPost from '../../server/api/elections/[id]/publish.post'
import cancelPost from '../../server/api/elections/[id]/cancel.post'
import logGet from '../../server/api/elections/[id]/log.get'
import electorateOptions from '../../server/api/elections/electorate-options.get'
import advance from '../../server/tasks/advance-elections'
import electorate from '../../server/contributions/core.health-check/electorate'

const handle = server({
  'GET /api/elections': listGet,
  'POST /api/elections': createPost,
  'GET /api/elections/:id': electionGet,
  'PATCH /api/elections/:id': electionPatch,
  'POST /api/elections/:id/contests': contestsPost,
  'POST /api/elections/:id/officials': officialsPost,
  'POST /api/elections/:id/officials/:official/end': officialEnd,
  'POST /api/elections/:id/publish': publishPost,
  'POST /api/elections/:id/cancel': cancelPost,
  'GET /api/elections/:id/log': logGet,
  'GET /api/elections/electorate-options': electorateOptions,
})
const NOW = Date.parse('2026-12-01T10:00:00Z')
const HOUR = 3_600_000
const DAY = 24 * HOUR
type Actor = ReturnType<typeof person>
let manager: Actor
let officer: Actor

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, NOW).run()
  return id
}
async function req<T = any>(method: string, path: string, body?: object, actor: Actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const timetable = (offset = 0) => ({
  title: 'Committee elections 2027',
  nominationsOpenAt: NOW + offset + 8 * DAY,
  nominationsCloseAt: NOW + offset + 15 * DAY,
  votingOpensAt: NOW + offset + 16 * DAY,
  votingClosesAt: NOW + offset + 18 * DAY,
})
async function draft(): Promise<string> {
  const id = (await req('POST', '/api/elections', timetable())).body.id as string
  const added = await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Publicity officer', seats: 1 })
  expect(added.body).toMatchObject({ id: expect.any(String) })
  return id
}
const appoint = (id: string, accountId = officer.accountId!) => req('POST', `/api/elections/${id}/officials`, { accountId, role: 'returning-officer' })
const run = () => inContext(() => advance(createUnit().view(), { dueAt: nowMs() }) as Promise<void>)
const state = async (id: string) => (await rows<{ state: string }>('SELECT state FROM elections_elections WHERE id = ?', id))[0]!.state

beforeAll(async () => {
  setClock(NOW)
  await setModule('elections', true)
  await setModule('membership', true)
  manager = person(['elections.election.manage', 'elections.election.view'], { accountId: await account('Manager') })
  officer = person([], { accountId: await account('Returning officer') })
})
beforeEach(() => {
  resetRateLimits()
  setClock(NOW)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'elections.returning-officer': ['elections.election.run'], 'elections.official': ['elections.election.view'] }) })
})
afterAll(() => {
  setClock(undefined)
  setAccessProvider(testAccess)
})

describe('switching Elections on (EL-01)', () => {
  it.skipIf(keptOff('membership'))('says so when who may vote names a fact of a module that is off', async () => {
    expect((await inContext(() => electorate.check())).state).toBe('ok')
    await setModule('membership', false)
    try {
      expect(await inContext(() => electorate.check())).toMatchObject({ state: 'warning', sentence: expect.stringContaining('fact:membership.voter') })
    }
    finally {
      await setModule('membership', true)
    }
  })
})

describe('a draft election (EL-02)', () => {
  it('takes who may vote from the setting and is seen only in the console', async () => {
    const id = await draft()
    const r = await req('GET', `/api/elections/${id}`)
    expect(r.body.election).toMatchObject({ state: 'draft', electorateRefs: ['fact:membership.voter'], receipts: true, resultsAudience: 'members' })
    expect(r.body.contests[0]).toMatchObject({ kind: 'seats', title: 'Publicity officer', method: 'stv', includeRon: true, candidateRefs: ['fact:membership.holder'] })
    expect((await req('GET', '/api/elections')).body.elections.map((e: { id: string }) => e.id)).toContain(id)
    expect((await req('GET', '/api/elections', undefined, person([], { accountId: await account('Member') }))).status).toBe(403)
  })

  it('refuses a timetable that does not run forward, naming the field', async () => {
    const backwards = await req('POST', '/api/elections', { ...timetable(), nominationsCloseAt: NOW + 7 * DAY })
    expect(backwards.body).toMatchObject({ code: 'elections.election.times', fields: { nominationsCloseAt: expect.any(String) } })
    const short = await req('POST', '/api/elections', { ...timetable(), votingClosesAt: NOW + 16 * DAY + HOUR })
    expect(short.body.fields).toHaveProperty('votingClosesAt')
  })

  it('refuses a show of hands for seats', async () => {
    const id = (await req('POST', '/api/elections', timetable())).body.id
    expect((await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Chair', voting: 'show-of-hands' })).body.code).toBe('elections.contest.show-of-hands')
  })
})

describe('who may vote (EL-19, E4)', () => {
  it.skipIf(keptOff('membership'))('offers the requirements switched on, with only the facts whose holders can be counted, and the default', async () => {
    const r = await req('GET', '/api/elections/electorate-options')
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const values = r.body.options.map((o: { value: string }) => o.value)
    expect(values).toContain('fact:membership.voter')
    expect(values).not.toContain('fact:core.access-scheme')
    // E1: only countable facts, so the electorate can be counted exactly.
    expect(values.every((v: string) => v.startsWith('fact:'))).toBe(true)
    expect(r.body.defaults).toEqual(['fact:membership.voter'])
    expect((await req('GET', '/api/elections/electorate-options', undefined, person([], { accountId: await account('Member') }))).status).toBe(403)
  })

  it('takes any requirement in a draft, but publishes only when every one is a fact whose holders can be counted (E1)', async () => {
    const id = (await req('POST', '/api/elections', { ...timetable(), electorateRefs: ['fact:core.access-scheme'] })).body.id as string
    expect((await req('GET', `/api/elections/${id}`)).body.election.electorateRefs).toEqual(['fact:core.access-scheme'])
    await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Publicity officer', seats: 1 })
    await appoint(id)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).body).toMatchObject({ code: 'elections.election.electorate-uncountable', fields: { electorateRefs: expect.any(String) } })
    expect((await req('PATCH', `/api/elections/${id}`, { ...timetable(), electorateRefs: ['fact:nobody.declares-this'] })).status).toBe(200)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).body.code).toBe('elections.election.electorate-unknown')
    expect((await req('PATCH', `/api/elections/${id}`, { ...timetable(), electorateRefs: ['fact:membership.voter', 'fact:core.access-scheme'] })).status).toBe(200)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).body).toMatchObject({ code: 'elections.election.electorate-uncountable' })
    if (!keptOff('membership')) {
      expect((await req('PATCH', `/api/elections/${id}`, { ...timetable(), electorateRefs: ['fact:membership.voter', 'membership:any'] })).status).toBe(200)
      expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).body).toMatchObject({ code: 'elections.election.electorate-uncountable' })
    }
    expect((await req('PATCH', `/api/elections/${id}`, { ...timetable(), electorateRefs: ['fact:membership.voter'] })).status).toBe(200)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).status).toBe(200)
    expect(await state(id)).toBe('scheduled')
  })
})

describe('the returning officer (EL-03)', () => {
  it('may run their own election only, through the fact, until stood down', async () => {
    const id = await draft()
    const other = await draft()
    const appointed = await appoint(id)
    expect(appointed.status).toBe(200)
    expect((await req('GET', `/api/elections/${id}`, undefined, officer)).body.mayRun).toBe(true)
    expect((await req('GET', `/api/elections/${other}`, undefined, officer)).status).toBe(403)
    expect((await appoint(id, await account('Second'))).body.code).toBe('elections.official.one-returning')
    expect((await req('POST', `/api/elections/${id}/officials/${appointed.body.id}/end`)).status).toBe(200)
    expect((await req('GET', `/api/elections/${id}`, undefined, officer)).status).toBe(403)
  })

  it('refuses someone who stands in the election', async () => {
    const id = await draft()
    const contest = (await rows<{ id: string }>('SELECT id FROM elections_contests WHERE election_id = ?', id))[0]!.id
    const nominee = await account('Nominee')
    await env.DB.prepare('INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, state, created_at, updated_at) VALUES (?, ?, ?, \'Nominee\', \'submitted\', ?, ?)')
      .bind(newId('elm'), contest, nominee, NOW, NOW).run()
    expect((await appoint(id, nominee)).body.code).toBe('elections.official-conflict')
  })
})

describe('the notice and the clock (EL-04)', () => {
  it('refuses to publish without a returning officer, or with too little notice', async () => {
    const id = await draft()
    expect((await req('POST', `/api/elections/${id}/publish`, {}, person(['elections.election.run']))).body.code).toBe('elections.election.no-returning-officer')
    await appoint(id)
    const soon = await req('PATCH', `/api/elections/${id}`, { ...timetable(-7 * DAY) })
    expect(soon.status).toBe(200)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).body.code).toBe('elections.election.notice-short')
  })

  it('moves through every stage within one run of each time, and never early', async () => {
    const id = await draft()
    await appoint(id)
    expect((await req('POST', `/api/elections/${id}/publish`, {}, officer)).status).toBe(200)
    expect(await state(id)).toBe('scheduled')
    await run()
    expect(await state(id)).toBe('scheduled')
    const stops: [number, string][] = [[8 * DAY, 'nominations'], [15 * DAY, 'candidates'], [16 * DAY, 'voting'], [18 * DAY, 'closed']]
    for (const [at, expected] of stops) {
      setClock(NOW + at - 60_000)
      await run()
      expect(await state(id)).not.toBe(expected)
      setClock(NOW + at + 4 * 60_000)
      await run()
      expect(await state(id)).toBe(expected)
    }
    const log = (await req('GET', `/api/elections/${id}/log`)).body.log.map((l: { action: string }) => l.action)
    expect(log.slice(0, 2).sort()).toEqual(['eligible-counted', 'voting-closed'])
    expect(log.slice(2, 5)).toEqual(['voting-opened', 'nominations-closed', 'nominations-opened'])
    expect(log.slice(5).sort()).toEqual(['notice-published', 'official-appointed'])
  })

  it('catches up every stage passed when a run comes late, but waits for undecided nominations', async () => {
    const id = await draft()
    await appoint(id)
    await req('POST', `/api/elections/${id}/publish`, {}, officer)
    const contest = (await rows<{ id: string }>('SELECT id FROM elections_contests WHERE election_id = ?', id))[0]!.id
    await env.DB.prepare('INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, state, created_at, updated_at) VALUES (?, ?, ?, \'Late\', \'submitted\', ?, ?)')
      .bind(newId('elm'), contest, await account('Late'), NOW, NOW).run()
    setClock(NOW + 17 * DAY)
    await run()
    expect(await state(id)).toBe('candidates')
    await env.DB.prepare('UPDATE elections_nominations SET state = \'valid\' WHERE contest_id = ?').bind(contest).run()
    await run()
    expect(await state(id)).toBe('voting')
  })

  it('lapses nominations still waiting when nominations close', async () => {
    const id = await draft()
    await appoint(id)
    await req('POST', `/api/elections/${id}/publish`, {}, officer)
    const contest = (await rows<{ id: string }>('SELECT id FROM elections_contests WHERE election_id = ?', id))[0]!.id
    const waiting = newId('elm')
    await env.DB.prepare('INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, state, created_at, updated_at) VALUES (?, ?, ?, \'Waiting\', \'awaiting-support\', ?, ?)')
      .bind(waiting, contest, await account('Waiting'), NOW, NOW).run()
    setClock(NOW + 15 * DAY + HOUR)
    await run()
    expect((await rows<{ state: string }>('SELECT state FROM elections_nominations WHERE id = ?', waiting))[0]!.state).toBe('withdrawn')
  })

  it('cancels with a reason and fixes a started election\'s details', async () => {
    const id = await draft()
    await appoint(id)
    await req('POST', `/api/elections/${id}/publish`, {}, officer)
    setClock(NOW + 9 * DAY)
    await run()
    expect((await req('PATCH', `/api/elections/${id}`, timetable())).body.code).toBe('elections.election.started')
    expect((await req('POST', `/api/elections/${id}/cancel`, { reason: 'The general meeting was postponed.' })).status).toBe(200)
    expect(await state(id)).toBe('cancelled')
  })
})
