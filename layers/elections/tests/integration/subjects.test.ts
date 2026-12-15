// EL-26 with Governance's GV-18: a seat contest elects to a committee post. The post gives the seats,
// candidate rules and term; the final result starts each winner's term; a seat clash fails the declaration.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs } from '#kit'
import { env, inContext, keptOff, rows, server, setModule } from '../../../../tests/integration/helpers'
import declarePost from '../../server/api/elections/[id]/declare.post'
import subjectsGet from '../../server/api/elections/subjects.get'
import applyPost from '../../server/api/elections/results/[id]/apply.post'
import { at, cast, DAY, NOW, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({
  'POST /api/elections/:id/declare': declarePost,
  'GET /api/elections/subjects': subjectsGet,
  'POST /api/elections/results/:id/apply': applyPost,
})
async function call<T = any>(method: string, path: string, actor: Actor, body?: object): Promise<{ status: number, body: T }> {
  const headers = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await extra(new Request(`https://test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }))
  return { status: r.status, body: await r.json() as T }
}

let bodyId = ''
async function post(name: string, options: { seats?: number, electable?: boolean, requirements?: string[] } = {}): Promise<string> {
  const id = newId('gvp')
  await env.DB.prepare(`INSERT INTO governance_posts (id, body_id, key, name, seats, electable, term_rule, term_days, requirements, listed, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'days', 365, ?, 1, 1, ?, ?)`).bind(id, bodyId, `${name.toLowerCase()}-${id.slice(-6)}`, name, options.seats ?? 1, options.electable === false ? 0 : 1,
    JSON.stringify(options.requirements ?? []), NOW, NOW).run()
  return id
}
const terms = (postId: string) => rows<{ account_id: string, capacity: string, starts_on: string, ends_on: string | null, source: string }>(
  'SELECT account_id, capacity, starts_on, ends_on, source FROM governance_terms WHERE post_id = ? ORDER BY starts_on, account_id', postId)

/** An unopposed contest for the post, declared once voting closes (E6), so no count is needed. */
async function returned(postId: string, candidates: string[], body: object = {}): Promise<{ id: string, contest: string, candidates: Record<string, string> }> {
  const e = await voting([{ body: { kind: 'seats', title: 'Treasurer', includeRon: false, subjectRef: `governance.post:${postId}`, seats: candidates.length, ...body }, candidates }])
  at(18 * DAY + 60_000)
  await run()
  return { id: e.id, contest: e.contests[0]!, candidates: e.candidates }
}
const makeFinal = async () => {
  at(18 * DAY + 60_000 + 48 * 3_600_000 + 60_000)
  await run()
}
const accountOf = async (nominationId: string) => (await rows<{ account_id: string }>('SELECT account_id FROM elections_nominations WHERE id = ?', nominationId))[0]!.account_id

beforeAll(async () => {
  await setModule('governance', true)
  // The clock's run builds the new holder's link outside a request.
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true })
    await unit.commit()
  })
  bodyId = newId('gvb')
  await env.DB.prepare('INSERT INTO governance_bodies (id, name, listed, sort_order, created_at, updated_at) VALUES (?, \'Trustees\', 1, 1, ?, ?)').bind(bodyId, NOW, NOW).run()
})

describe('electing to a committee post (EL-26, GV-18)', () => {
  it.skipIf(keptOff('governance'))('offers electable posts with the seats, candidate rules and term each gives', async () => {
    at(0)
    const chair = await post('Chair', { seats: 2, requirements: ['membership.voter'] })
    await post('Bursar', { electable: false })
    const { body } = await call('GET', '/api/elections/subjects?q=chai', cast.manager)
    expect(body.subjects).toEqual([{
      ref: `governance.post:${chair}`, label: 'Chair, Trustees', kind: 'governance.post', kindLabel: 'Committee post',
      seats: 2, candidateRefs: ['membership.voter'], term: { from: '2026-12-01', to: '2027-11-30' },
    }])
    expect((await call('GET', '/api/elections/subjects', await someone('Nobody'))).status).toBe(403)
  })

  it.skipIf(keptOff('governance'))('takes the post\'s candidate rules unless the contest gives its own, and refuses a subject nobody offers', async () => {
    at(0)
    const chair = await post('Chair', { requirements: ['membership.voter'] })
    const id = (await req('POST', '/api/elections', { title: 'AGM', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id
    const made = await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Chair', subjectRef: `governance.post:${chair}` })
    expect(made.status).toBe(200)
    expect(await rows('SELECT subject_ref, candidate_refs FROM elections_contests WHERE id = ?', made.body.id)).toEqual([{ subject_ref: `governance.post:${chair}`, candidate_refs: '["membership.voter"]' }])
    expect((await req('POST', `/api/elections/${id}/contests`, { kind: 'seats', title: 'Chair', subjectRef: 'governance.post:gvp_none' })).body.code).toBe('elections.contest.subject')
    expect((await req('POST', `/api/elections/${id}/contests`, { kind: 'motion', title: 'Budget', motionText: 'Adopt it', subjectRef: `governance.post:${chair}` })).body.code).toBe('elections.contest.subject')
  })

  it.skipIf(keptOff('governance'))('starts each winner\'s term, elected, when the result becomes final', async () => {
    const treasurer = await post('Treasurer', { seats: 2 })
    const e = await returned(treasurer, ['Ada', 'Ben'], { termFrom: '2027-01-01', termTo: '2027-12-31' })
    expect((await call('POST', `/api/elections/${e.id}/declare`, cast.officer, {})).status).toBe(200)
    expect(await terms(treasurer)).toEqual([])
    await makeFinal()
    const winners = [await accountOf(e.candidates.Ada!), await accountOf(e.candidates.Ben!)].sort()
    expect(await terms(treasurer)).toEqual(winners.map(accountId => ({ account_id: accountId, capacity: 'elected', starts_on: '2027-01-01', ends_on: '2027-12-31', source: `elections.contest:${e.contest}` })))
    expect(await rows('SELECT applied FROM elections_results WHERE contest_id = ?', e.contest)).toEqual([{ applied: 1 }])
    expect((await rows('SELECT 1 FROM elections_log WHERE election_id = ? AND action = \'applied\'', e.id)).length).toBe(1)
  })

  it.skipIf(keptOff('governance'))('fails the declaration on a seat clash, naming the winner and the holder', async () => {
    const secretary = await post('Secretary')
    const holder = await someone('Pat Holder')
    await env.DB.prepare('INSERT INTO governance_terms (id, post_id, account_id, capacity, starts_on, ends_on, recorded_by, created_at) VALUES (?, ?, ?, \'appointed\', \'2026-08-01\', \'2027-07-31\', ?, ?)')
      .bind(newId('gvt'), secretary, holder.accountId, holder.accountId, NOW).run()
    const e = await returned(secretary, ['Sam Winner'], { termFrom: '2027-01-01', termTo: '2027-12-31' })
    const refused = await call('POST', `/api/elections/${e.id}/declare`, cast.officer, {})
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('governance.term.seats-full')
    expect(refused.body.reason).toMatch(/Sam Winner.*Pat Holder/)
    expect(await rows('SELECT state FROM elections_elections WHERE id = ?', e.id)).toEqual([{ state: 'closed' }])
  })

  it.skipIf(keptOff('governance'))('leaves the result unapplied while Governance is off, for the returning officer to apply later', async () => {
    const steward = await post('Steward')
    const e = await returned(steward, ['Cy'], { termFrom: '2027-02-01', termTo: '2027-12-31' })
    await call('POST', `/api/elections/${e.id}/declare`, cast.officer, {})
    await setModule('governance', false)
    await makeFinal()
    const [result] = await rows<{ id: string, state: string, applied: number }>('SELECT id, state, applied FROM elections_results WHERE contest_id = ?', e.contest)
    expect(result).toMatchObject({ state: 'final', applied: 0 })
    expect((await call('POST', `/api/elections/results/${result!.id}/apply`, cast.officer, {})).body.code).toBe('elections.result.no-subject')
    await setModule('governance', true)
    expect(await terms(steward)).toEqual([])
    expect((await call('POST', `/api/elections/results/${result!.id}/apply`, cast.officer, {})).status).toBe(200)
    expect(await terms(steward)).toEqual([expect.objectContaining({ account_id: await accountOf(e.candidates.Cy!), starts_on: '2027-02-01' })])
    expect((await call('POST', `/api/elections/results/${result!.id}/apply`, cast.officer, {})).body.code).toBe('elections.result.applied')
  })
})
