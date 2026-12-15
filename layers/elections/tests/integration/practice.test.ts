// Practice mode for the meeting desk (EL-27 to EL-29, PM-20): elections.meeting opens a meeting under
// way with the trainee as teller; a paper handed over, a show of hands and a batch each tick, and
// nothing reaches the real database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, type Actor } from '#kit'
import { newId } from '#kit/ids'
import { guardOutsideCalls, setPracticeGate } from '#kit/practice/gate'
import { practiceGate } from '../../../core/server/practice/gate'
import start from '../../../core/server/api/core/practice/start.post'
import session from '../../../core/server/api/core/practice/session.get'
import deskGet from '../../server/api/elections/[id]/desk/index.get'
import personGet from '../../server/api/elections/[id]/desk/[account].get'
import handOverPost from '../../server/api/elections/[id]/desk/[account].post'
import papersPost from '../../server/api/elections/contests/[id]/papers.post'
import tallyPost from '../../server/api/elections/contests/[id]/tally.post'
import votersGet from '../../server/api/elections/[id]/voters.get'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({
  'POST /api/core/practice/start': start,
  'GET /api/core/practice/session': session,
  'GET /api/elections/:id/desk': deskGet,
  'GET /api/elections/:id/desk/:account': personGet,
  'POST /api/elections/:id/desk/:account': handOverPost,
  'POST /api/elections/contests/:id/papers': papersPost,
  'POST /api/elections/contests/:id/tally': tallyPost,
  'GET /api/elections/:id/voters': votersGet,
})
const MARK = { 'proscenium-practice': '1', 'referer': 'http://test/practice/live/elections' }
const marked = async (actor: Actor, method: string, path: string, body?: unknown) => {
  const response = await call(handle, method, path, { actor, body, headers: { ...MARK, 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const passed = async (me: Actor) => (await marked(me, 'GET', '/api/core/practice/session')).body.tasks.filter((t: any) => t.passedAt).map((t: any) => t.id).sort()

beforeAll(async () => {
  setPracticeGate(practiceGate)
  guardOutsideCalls()
  await setModule('elections', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
})
afterAll(() => setPracticeGate(undefined))

describe('practising the meeting desk', () => {
  it('opens a meeting under way and ticks a hand-over, a show of hands and a batch of papers', async () => {
    const me = person(['core.practice.manage'])
    const started = await call(handle, 'POST', '/api/core/practice/start', { actor: me, body: { scenario: 'elections.meeting' }, headers: MARK })
    const body = await started.json() as any
    expect(started.status, JSON.stringify(body)).toBe(200)
    const electionId = String(body.to).split('/').at(-1)!
    expect(body.to).toBe(`/practice/live/elections/${electionId}`)
    const desk = (await marked(me, 'GET', `/api/elections/${electionId}/desk`)).body
    expect(desk.turnout).toMatchObject({ voted: 1, inPerson: 0 })
    const [ballot, hands] = desk.contests
    expect(ballot).toMatchObject({ voting: 'ballot', paper: { options: ['yes', 'no', 'abstain'] } })
    expect(hands).toMatchObject({ voting: 'show-of-hands' })

    const find = async (name: string) => (await marked(me, 'GET', `/api/elections/${electionId}/voters?q=${encodeURIComponent(name)}`)).body.people[0].id as string
    const robin = await find('Robin Testwell')
    expect((await marked(me, 'GET', `/api/elections/${electionId}/desk/${robin}`)).body).toMatchObject({ standing: 'voted', channel: 'online' })
    const ash = await find('Ash Example')
    expect((await marked(me, 'GET', `/api/elections/${electionId}/desk/${ash}`)).body).toMatchObject({ standing: 'may-vote' })
    expect(await passed(me)).toEqual([])

    expect((await marked(me, 'POST', `/api/elections/${electionId}/desk/${ash}`, {})).status).toBe(200)
    expect(await passed(me)).toEqual(['hand-over'])
    expect((await marked(me, 'POST', `/api/elections/contests/${hands.id}/tally`, { for: 12, against: 1, abstain: 0 })).status).toBe(200)
    expect((await marked(me, 'POST', `/api/elections/contests/${ballot.id}/papers`, { papers: [{ choices: ['yes'] }] })).status).toBe(200)
    expect(await passed(me)).toEqual(['hand-over', 'hands', 'papers'])
    expect(await rows('SELECT id FROM elections_elections WHERE id = ?', electionId)).toEqual([])
  })
})
