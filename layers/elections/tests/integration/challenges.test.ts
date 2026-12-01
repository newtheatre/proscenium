// EL-25 (rules D3, D4): within the window someone who voted, or a candidate, challenges a result; the
// returning officer dismisses, recounts or sets it aside, and a recount that differs declares afresh.
import { beforeEach, describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { rows, server } from '../../../../tests/integration/helpers'
import declarePost from '../../server/api/elections/[id]/declare.post'
import resultsGet from '../../server/api/elections/[id]/results.get'
import challengePost from '../../server/api/elections/results/[id]/challenge.post'
import answerPost from '../../server/api/elections/results/[id]/answer.post'
import { at, cast, DAY, member, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const HOUR = 3_600_000
const extra = server({
  'POST /api/elections/:id/declare': declarePost,
  'GET /api/elections/:id/results': resultsGet,
  'POST /api/elections/results/:id/challenge': challengePost,
  'POST /api/elections/results/:id/answer': answerPost,
})
async function call<T = any>(method: string, path: string, actor: Actor, body?: object): Promise<{ status: number, body: T }> {
  const headers = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem'), 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) }
  const r = await extra(new Request(`https://test${path}`, { method, headers, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined }))
  return { status: r.status, body: await r.json() as T }
}
const DECLARED = 18 * DAY + 60_000

let e: { id: string, contest: string, win: string, lose: string, voters: Actor[], loser: Actor }
let resultId: string
async function declared(): Promise<void> {
  const v = await voting([{ body: { kind: 'seats', title: 'Chair', method: 'plurality' }, candidates: ['Win', 'Lose'] }])
  const voters = [await member('First'), await member('Second')]
  for (const who of voters) await req('POST', `/api/elections/${v.id}/vote`, { ballots: [{ contestId: v.contests[0], choices: [v.candidates.Win] }] }, who)
  const loser = await someone('Lose')
  await rows('UPDATE elections_nominations SET account_id = ? WHERE id = ?', loser.accountId, v.candidates.Lose)
  at(DECLARED)
  await run()
  await req('POST', `/api/elections/contests/${v.contests[0]}/count`, {}, cast.officer)
  expect((await call('POST', `/api/elections/${v.id}/declare`, cast.officer)).status).toBe(200)
  e = { id: v.id, contest: v.contests[0]!, win: v.candidates.Win!, lose: v.candidates.Lose!, voters, loser }
  resultId = (await rows<{ id: string }>('SELECT id FROM elections_results WHERE contest_id = ?', e.contest))[0]!.id
}
const challenge = (who: Actor, text = 'Two papers were counted twice.') => call('POST', `/api/elections/results/${resultId}/challenge`, who, { text })
const answer = (body: object, id = resultId) => call('POST', `/api/elections/results/${id}/answer`, cast.officer, body)
const result = async (id = resultId) => (await rows<{ state: string, challenges_open: number, void_reason: string | null }>('SELECT state, challenges_open, void_reason FROM elections_results WHERE id = ?', id))[0]

beforeEach(declared)

describe('challenging a result (EL-25)', () => {
  it('takes a challenge from a voter or a candidate within the window, tells the returning officer, and logs numbers only', async () => {
    expect((await call('GET', `/api/elections/${e.id}/results`, e.voters[0]!)).body).toMatchObject({ mayChallenge: true, results: [{ challengesOpen: 0, challengeUntil: nowMs() + 48 * HOUR }] })
    expect((await call('GET', `/api/elections/${e.id}/results`, await member('Did not vote'))).body.mayChallenge).toBe(false)
    expect((await challenge(await member('Did not vote either'))).body.code).toBe('elections.challenge.not-entitled')
    expect((await challenge(e.voters[0]!)).status).toBe(200)
    expect((await challenge(e.loser)).status).toBe(200)
    expect(await result()).toMatchObject({ state: 'provisional', challenges_open: 2 })
    const told = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = \'elections.challenged\' AND account_id = ?', cast.officer.accountId)
    expect(told.map(r => JSON.parse(r.payload))).toEqual(expect.arrayContaining([expect.objectContaining({ contest: 'Chair', from: 'First', text: 'Two papers were counted twice.' })]))
    expect(await rows<{ figures: string }>('SELECT figures FROM elections_log WHERE election_id = ? AND action = \'challenged\' ORDER BY created_at', e.id)).toHaveLength(2)
    at(DECLARED + 48 * HOUR + 1000)
    expect((await challenge(e.voters[1]!)).body.code).toBe('elections.challenge.closed')
  })

  it('holds the result provisional while a challenge is open, and dismissing lets it go final', async () => {
    await challenge(e.voters[0]!)
    at(DECLARED + 48 * HOUR + 60_000)
    await run()
    expect(await result()).toMatchObject({ state: 'provisional' })
    expect((await call('POST', `/api/elections/results/${resultId}/answer`, e.voters[0]!, { answer: 'dismiss' })).status).toBe(403)
    expect((await answer({ answer: 'dismiss' })).status).toBe(200)
    expect((await answer({ answer: 'dismiss' })).body.code).toBe('elections.challenge.none-open')
    await run()
    expect(await result()).toMatchObject({ state: 'final', challenges_open: 0 })
  })

  it('answers with a recount: the same outcome keeps the result, a different one sets it aside and declares afresh', async () => {
    await challenge(e.voters[0]!)
    expect((await answer({ answer: 'recount' })).status).toBe(422)
    expect((await answer({ answer: 'recount', reason: 'Checking the count.' })).body).toEqual({ changed: false })
    expect(await result()).toMatchObject({ state: 'provisional', challenges_open: 0 })

    await challenge(e.voters[1]!)
    await rows('UPDATE elections_ballots SET choices = ? WHERE contest_id = ?', JSON.stringify([e.lose]), e.contest)
    at(DECLARED + HOUR)
    expect((await answer({ answer: 'recount', reason: 'Papers were entered against the wrong candidate.' })).body).toEqual({ changed: true })
    expect(await result()).toMatchObject({ state: 'void', void_reason: 'Papers were entered against the wrong candidate.' })
    const fresh = await rows<{ elected: string, state: string, declared_at: number }>('SELECT elected, state, declared_at FROM elections_results WHERE contest_id = ? AND state <> \'void\'', e.contest)
    expect(fresh).toEqual([{ elected: JSON.stringify([e.lose]), state: 'provisional', declared_at: nowMs() }])
    at(DECLARED + 48 * HOUR + 60_000)
    await run()
    expect((await rows('SELECT state FROM elections_elections WHERE id = ?', e.id))[0]).toEqual({ state: 'declared' })
  })

  it('sets a challenged result aside with a reason, and a recount then declares the contest again', async () => {
    expect((await answer({ answer: 'void', reason: 'No challenge yet.' })).body.code).toBe('elections.challenge.none-open')
    await challenge(e.loser)
    expect((await answer({ answer: 'void', reason: 'The ballot box was left open overnight.' })).status).toBe(200)
    expect(await result()).toMatchObject({ state: 'void', void_reason: 'The ballot box was left open overnight.' })
    expect((await call('GET', `/api/elections/${e.id}/results`, e.voters[0]!)).body.results).toMatchObject([{ state: 'void' }])
    expect((await answer({ answer: 'recount', reason: 'Counting again.' })).body).toEqual({ changed: true })
    expect(await rows('SELECT state FROM elections_results WHERE contest_id = ? ORDER BY state', e.contest)).toEqual([{ state: 'provisional' }, { state: 'void' }])
  })

  it('holds the election declared for a fresh window after a result is set aside with nothing in its place, so a recount can still come (E2)', async () => {
    await challenge(e.loser)
    at(DECLARED + 47 * HOUR)
    expect((await answer({ answer: 'void', reason: 'The ballot box was left open overnight.' })).status).toBe(200)
    at(DECLARED + 48 * HOUR + 60_000)
    await run()
    expect(await rows('SELECT state FROM elections_elections WHERE id = ?', e.id)).toEqual([{ state: 'declared' }])
    expect((await answer({ answer: 'recount', reason: 'Counting again.' })).body).toEqual({ changed: true })
    at(DECLARED + 96 * HOUR + 60_000)
    await run()
    expect(await rows('SELECT state FROM elections_elections WHERE id = ?', e.id)).toEqual([{ state: 'final' }])
  })

  it('makes the election final without a set-aside result once the fresh window passes with no recount (E2)', async () => {
    await challenge(e.loser)
    at(DECLARED + 47 * HOUR)
    await answer({ answer: 'void', reason: 'The ballot box was left open overnight.' })
    at(DECLARED + 47 * HOUR + 48 * HOUR + 60_000)
    await run()
    expect(await rows('SELECT state FROM elections_elections WHERE id = ?', e.id)).toEqual([{ state: 'final' }])
  })
})
