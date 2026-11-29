// EL-11: every result is declared at once, shown to its audience from then, and made final by the
// clock when the challenge window ends; unopposed returns (E6) and an inquorate election (C6).
import { describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { rows, server } from '../../../../tests/integration/helpers'
import declarePost from '../../server/api/elections/[id]/declare.post'
import resultsGet from '../../server/api/elections/[id]/results.get'
import { at, cast, DAY, member, req, run, someone, useStage, voting } from './stage'
import type { Actor } from './stage'

useStage()

const extra = server({ 'POST /api/elections/:id/declare': declarePost, 'GET /api/elections/:id/results': resultsGet })
async function call<T = any>(method: string, path: string, actor?: Actor, body?: object): Promise<{ status: number, body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'host': 'test', 'idempotency-key': newId('idem') }
  if (actor) headers['x-test-actor'] = JSON.stringify({ ...actor, reassertedAt: nowMs() })
  const r = await extra(new Request(`https://test${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }))
  return { status: r.status, body: await r.json() as T }
}
const declare = (id: string) => call('POST', `/api/elections/${id}/declare`, cast.officer, {})
const close = async () => {
  at(18 * DAY + 60_000)
  await run()
}
const stateOf = async (id: string) => (await rows<{ state: string }>('SELECT state FROM elections_elections WHERE id = ?', id))[0]!.state

describe('declaring results (EL-11)', () => {
  it('declares every contest at once once each is counted, for the electorate to see', async () => {
    const e = await voting([
      { body: { kind: 'seats', title: 'Chair', method: 'plurality', includeRon: true }, candidates: ['Hal', 'Ivy'] },
      { body: { kind: 'seats', title: 'Treasurer', includeRon: false }, candidates: ['Jem'] },
    ])
    const [chair, treasurer] = e.contests
    const paper = (await req('GET', `/api/elections/${e.id}/paper`, undefined, await member('Looker'))).body
    expect(paper.contests.map((c: { contestId: string }) => c.contestId)).toEqual([chair])
    const voter = await member('Voter')
    await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: chair, choices: [e.candidates.Ivy] }] }, voter)
    expect((await declare(e.id)).body.code).toBe('elections.declare.not-closed')
    await close()
    expect((await declare(e.id)).body.code).toBe('elections.declare.uncounted')
    await req('POST', `/api/elections/contests/${chair}/count`, {}, cast.officer)
    expect((await call('GET', `/api/elections/${e.id}/results`, voter)).body.code).toBe('elections.results.not-yet')
    expect((await declare(e.id)).status).toBe(200)
    const shown = (await call('GET', `/api/elections/${e.id}/results`, voter)).body
    expect(shown).toMatchObject({ state: 'declared', turnout: 1 })
    expect(shown.results).toEqual([
      expect.objectContaining({ contestId: chair, state: 'provisional', elected: [{ id: e.candidates.Ivy, ballotName: 'Ivy' }], unfilled: 0, quorate: true }),
      expect.objectContaining({ contestId: treasurer, elected: [{ id: e.candidates.Jem, ballotName: 'Jem' }], unfilled: 0 }),
    ])
    expect((await rows<{ count_id: string | null }>('SELECT count_id FROM elections_results WHERE contest_id = ?', treasurer))[0]!.count_id).toBeNull()
    expect((await call('GET', `/api/elections/${e.id}/results`)).status).toBe(404)
    expect((await call('GET', `/api/elections/${e.id}/results`, await someone('Not a member'))).status).toBe(404)
  })

  it('leaves every seat unfilled when the election is inquorate (C6)', async () => {
    at(0)
    const e = await voting([{ body: { kind: 'seats', title: 'Chair', method: 'plurality', includeRon: true }, candidates: ['Kit'] }])
    await rows('UPDATE elections_elections SET quorum_kind = \'count\', quorum_value = 3 WHERE id = ?', e.id)
    await req('POST', `/api/elections/${e.id}/vote`, { ballots: [{ contestId: e.contests[0], choices: [e.candidates.Kit] }] }, await member('Lone voter'))
    await close()
    await req('POST', `/api/elections/contests/${e.contests[0]}/count`, {}, cast.officer)
    await declare(e.id)
    expect(await rows('SELECT elected, unfilled, quorate FROM elections_results WHERE contest_id = ?', e.contests[0])).toEqual([{ elected: '[]', unfilled: 1, quorate: 0 }])
  })

  it('makes results final when the challenge window ends, and not before', async () => {
    const e = await voting([{ body: { kind: 'seats', title: 'Chair', includeRon: false }, candidates: ['Lou'] }])
    await close()
    await declare(e.id)
    at(18 * DAY + 60_000 + 47 * 3_600_000)
    await run()
    expect(await stateOf(e.id)).toBe('declared')
    at(18 * DAY + 60_000 + 48 * 3_600_000 + 60_000)
    await run()
    expect(await stateOf(e.id)).toBe('final')
    expect(await rows('SELECT state FROM elections_results WHERE contest_id = ?', e.contests[0])).toEqual([{ state: 'final' }])
    expect((await rows('SELECT 1 FROM elections_log WHERE election_id = ? AND action = \'made-final\'', e.id)).length).toBe(1)
  })
})
