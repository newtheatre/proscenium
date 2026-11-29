// Practice mode for the show report on the night (PD-30, PM-20): productions.show-report opens tonight's
// practice performance with front of house's curtain up already in and two notes; recording to the
// last act down and submitting each tick once done, and nothing reaches the real database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, type Actor } from '#kit'
import { newId } from '#kit/ids'
import { guardOutsideCalls, setPracticeGate } from '#kit/practice/gate'
import { practiceGate } from '../../../core/server/practice/gate'
import start from '../../../core/server/api/core/practice/start.post'
import session from '../../../core/server/api/core/practice/session.get'
import reportGet from '../../server/api/productions/performances/[performance]/show-report/index.get'
import timingsPost from '../../server/api/productions/performances/[performance]/show-report/timings/index.post'
import submitPost from '../../server/api/productions/performances/[performance]/show-report/submit.post'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({
  'POST /api/core/practice/start': start,
  'GET /api/core/practice/session': session,
  'GET /api/productions/performances/:performance/show-report': reportGet,
  'POST /api/productions/performances/:performance/show-report/timings': timingsPost,
  'POST /api/productions/performances/:performance/show-report/submit': submitPost,
})
const MARK = { 'proscenium-practice': '1', 'referer': 'http://test/practice/live/show-report' }
const marked = async (actor: Actor, method: string, path: string, body?: unknown) => {
  const response = await call(handle, method, path, { actor, body, headers: { ...MARK, 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const passed = async (me: Actor) => (await marked(me, 'GET', '/api/core/practice/session')).body.tasks.filter((t: any) => t.passedAt).map((t: any) => t.id).sort()

beforeAll(async () => {
  setPracticeGate(practiceGate)
  guardOutsideCalls()
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await unit.commit()
  })
})
afterAll(() => setPracticeGate(undefined))

describe('practising the show report (PD-30)', () => {
  it('opens tonight with curtain up from front of house and two notes, and ticks the times and the submit', async () => {
    const me = person(['core.practice.manage'])
    const started = await call(handle, 'POST', '/api/core/practice/start', { actor: me, body: { scenario: 'productions.show-report' }, headers: MARK })
    const body = await started.json() as any
    expect(started.status, JSON.stringify(body)).toBe(200)
    const performanceId = String(body.to).split('/').at(-1)!
    expect(body.to).toBe(`/practice/live/show-report/${performanceId}`)
    const base = `/api/productions/performances/${performanceId}/show-report`
    const view = (await marked(me, 'GET', base)).body
    expect(view.timings).toEqual([expect.objectContaining({ kind: 'act-up', act: 1, source: 'front-of-house' })])
    expect(view.notes).toHaveLength(2)
    expect(view.notes.filter((n: any) => n.action)).toHaveLength(1)
    expect(view.can).toMatchObject({ write: true, submit: true })
    expect(await passed(me)).toEqual([])

    expect((await marked(me, 'POST', `${base}/timings`, { kind: 'act-down', act: 1, at: view.timings[0].at + 3_600_000 })).status).toBe(200)
    expect(await passed(me)).toEqual(['timings'])
    expect((await marked(me, 'POST', `${base}/submit`, { houseCount: 40 })).status).toBe(200)
    expect(await passed(me)).toEqual(['submit', 'timings'])
    expect(await rows('SELECT id FROM productions_show_reports WHERE performance_id = ?', performanceId)).toEqual([])
  })
})
