// Part 8, show reports (PD-28 to PD-33): one per performance, Front of house's prefill and the typed time
// that wins, what submitting needs, fixed after submit but for addenda, actions as tasks, and the chase.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { recordTiming as frontOfHouseTiming } from '../../../front-of-house/server/night'
import reportGet from '../../server/api/productions/performances/[performance]/show-report/index.get'
import reportPatch from '../../server/api/productions/performances/[performance]/show-report/index.patch'
import timingsPost from '../../server/api/productions/performances/[performance]/show-report/timings/index.post'
import timingPatch from '../../server/api/productions/performances/[performance]/show-report/timings/[timing].patch'
import notesPost from '../../server/api/productions/performances/[performance]/show-report/notes/index.post'
import correctPost from '../../server/api/productions/performances/[performance]/show-report/notes/[note]/correct.post'
import distributePost from '../../server/api/productions/performances/[performance]/show-report/distribute.post'
import submitPost from '../../server/api/productions/performances/[performance]/show-report/submit.post'
import listGet from '../../server/api/productions/[id]/show-reports.get'
import prefill from '../../server/listeners/prefill-report'
import { chaseReports } from '../../server/show-report-submit'
import { ruleHoldsNow } from '../../server/rules'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'GET /api/productions/performances/:performance/show-report': reportGet,
  'PATCH /api/productions/performances/:performance/show-report': reportPatch,
  'POST /api/productions/performances/:performance/show-report/timings': timingsPost,
  'PATCH /api/productions/performances/:performance/show-report/timings/:timing': timingPatch,
  'POST /api/productions/performances/:performance/show-report/notes': notesPost,
  'POST /api/productions/performances/:performance/show-report/notes/:note/correct': correctPost,
  'POST /api/productions/performances/:performance/show-report/submit': submitPost,
  'POST /api/productions/performances/:performance/show-report/distribute': distributePost,
  'GET /api/productions/:id/show-reports': listGet,
  'GET /api/core/record-tabs': recordTabs,
})
const NIGHT = Date.UTC(2026, 11, 7, 19, 30) // not-policy: a test's fixed evening
const HOUR = 3_600_000
const staff = person(['core.production.create', 'core.performance.schedule', 'core.venue.manage'])
const manager = person(['productions.report.submit'])
const other = person(['productions.report.submit'])

async function req<T = any>(method: string, path: string, body?: object, actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const run = (write: (unit: UnitView) => Promise<unknown>) => inContext(async () => {
  const unit = createUnit()
  await write(unit.view())
  await unit.commit()
})
let n = 0
async function production(): Promise<string> {
  return (await req('POST', '/api/core/productions', { title: `Reports ${++n}`, kind: 'own' }, staff)).body.id
}
async function performance(productionId: string, startsAt: number): Promise<string> {
  const venue = await req('POST', '/api/core/venues', { name: `Reports venue ${++n}` }, staff)
  const made = await req('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, endsAt: startsAt + 2 * HOUR, capacity: 100 }, staff)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${made.body.id}/schedule`, {}, staff)).status).toBe(200)
  return made.body.id
}
const base = (id: string) => `/api/productions/performances/${id}/show-report`
const report = async (id: string) => (await req('GET', base(id))).body
const tap = (id: string, body: object, actor = manager) => req('POST', `${base(id)}/timings`, body, actor)
async function department(slug: string): Promise<string> {
  return (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'core.department' AND slug = ?", slug))[0]!.id
}
async function played(id: string): Promise<void> {
  await tap(id, { kind: 'act-up', act: 1, at: NIGHT })
  await tap(id, { kind: 'act-down', act: 1, at: NIGHT + HOUR })
  await tap(id, { kind: 'act-up', act: 2, at: NIGHT + HOUR + HOUR / 4 })
  await tap(id, { kind: 'act-down', act: 2, at: NIGHT + 2 * HOUR })
}

beforeAll(async () => {
  setClock(NIGHT - 10 * HOUR)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({}) })
  await setModule('productions', true)
  await setModule('front-of-house', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await run(unit => changeSetting(unit, 'productions.reports.auto-distribute', false, { reason: 'test', confirm: true }))
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => resetRateLimits())

describe('show reports (PD-28 to PD-31)', () => {
  it('make one report per performance, however many start it at once', async () => {
    const id = await performance(await production(), NIGHT)
    const [a, b] = await Promise.all([req('PATCH', base(id), { summary: 'Went well.' }), req('PATCH', base(id), { summary: 'Went well.' }, other)])
    expect([a.status, b.status]).toEqual([200, 200])
    expect(await rows('SELECT id FROM productions_show_reports WHERE performance_id = ?', id)).toHaveLength(1)
    expect((await report(id)).report).toMatchObject({ state: 'draft', summary: 'Went well.' })
  })

  it('take Front of house\'s curtain up as act 1 up, and keep a typed time when Front of house corrects', async () => {
    const id = await performance(await production(), NIGHT)
    setClock(NIGHT + 5 * 60_000)
    const fromFront = async (at: number) => {
      await run(unit => frontOfHouseTiming(unit, { performanceId: id, kind: 'curtain_up', at, by: manager.accountId! }))
      const event = (await rows<{ payload: string }>("SELECT payload FROM core_events WHERE name = 'front-of-house.timing.recorded' AND record_id = ? ORDER BY rowid DESC LIMIT 1", id))[0]!
      await run(unit => prefill({ payload: JSON.parse(event.payload) } as never, unit))
    }
    await fromFront(NIGHT + 60_000)
    const prefilled = (await report(id)).timings
    expect(prefilled).toEqual([expect.objectContaining({ kind: 'act-up', act: 1, at: NIGHT + 60_000, source: 'front-of-house' })])
    await fromFront(NIGHT + 2 * 60_000)
    expect((await report(id)).timings[0]).toMatchObject({ at: NIGHT + 2 * 60_000, source: 'front-of-house' })
    expect((await req('PATCH', `${base(id)}/timings/${prefilled[0].id}`, { at: NIGHT + 3 * 60_000 })).status).toBe(200)
    await fromFront(NIGHT + 4 * 60_000)
    expect((await report(id)).timings[0]).toMatchObject({ at: NIGHT + 3 * 60_000, source: 'typed' })
    setClock(NIGHT - 10 * HOUR)
  })

  it('refuse to submit without the last act down or a show stop, naming what is missing', async () => {
    const id = await performance(await production(), NIGHT)
    await tap(id, { kind: 'act-up', act: 1, at: NIGHT })
    expect((await tap(id, { kind: 'act-up', act: 1, at: NIGHT })).body.code).toBe('productions.report.timing-recorded')
    expect((await report(id)).next).toEqual({ kind: 'act-down', act: 1 })
    const refused = await req('POST', `${base(id)}/submit`, {})
    expect(refused.status).toBe(422)
    expect(refused.body).toMatchObject({ code: 'productions.report.incomplete', fields: { timings: 'the last act down' } })
    await tap(id, { kind: 'show-stop', at: NIGHT + HOUR / 2 })
    expect((await report(id)).missing).toEqual([])
    expect((await req('POST', `${base(id)}/submit`, { houseCount: 80 })).status).toBe(200)
    expect((await report(id)).report).toMatchObject({ state: 'submitted', showStopped: true, snapshot: { houseCount: 80, stopped: true } })
  })

  it('know the show\'s acts from its first report that ran to the end, and call the last act down "Curtain down" (PD-49)', async () => {
    const p = await production()
    const first = await performance(p, NIGHT)
    const second = await performance(p, NIGHT + 24 * HOUR)
    expect((await report(second)).acts).toBeNull()
    await played(first)
    expect((await req('POST', `${base(first)}/submit`, { houseCount: 90 })).status).toBe(200)
    expect(await report(second)).toMatchObject({ acts: 2, next: { kind: 'act-up', act: 1 } })
    const night = NIGHT + 24 * HOUR
    await tap(second, { kind: 'act-up', act: 1, at: night })
    await tap(second, { kind: 'act-down', act: 1, at: night + HOUR })
    await tap(second, { kind: 'act-up', act: 2, at: night + HOUR + HOUR / 4 })
    expect((await report(second)).next).toEqual({ kind: 'act-down', act: 2, curtain: true })
    await tap(second, { kind: 'act-down', act: 2, at: night + 2 * HOUR })
    expect((await report(second)).next).toBeNull()
    // Its own report does not count itself.
    expect((await report(first)).acts).toBeNull()
  })

  it('fix the report once submitted, refusing timings, the summary and corrections, but taking addenda', async () => {
    const id = await performance(await production(), NIGHT)
    await played(id)
    const note = (await req('POST', `${base(id)}/notes`, { body: 'Prop table light failed.' })).body
    expect(note.kind).toBe('note')
    expect((await req('POST', `${base(id)}/notes/${note.id}/correct`, { body: 'Prop table light failed; replaced.' }, other)).body.code).toBe('productions.report.not-your-note')
    expect((await req('POST', `${base(id)}/notes/${note.id}/correct`, { body: 'Prop table light failed; replaced.' })).status).toBe(200)
    expect((await report(id)).notes).toEqual([expect.objectContaining({ body: 'Prop table light failed; replaced.', corrected: true })])
    const [first, second] = await Promise.all([req('POST', `${base(id)}/submit`, {}), req('POST', `${base(id)}/submit`, {})])
    expect([first.status, second.status].sort()).toEqual([200, 409])
    const timing = (await report(id)).timings[0]
    expect((await req('PATCH', `${base(id)}/timings/${timing.id}`, { at: NIGHT + 1 })).body.code).toBe('productions.report.submitted')
    expect((await req('PATCH', base(id), { summary: 'Changed.' })).body.code).toBe('productions.report.submitted')
    expect((await req('POST', `${base(id)}/notes/${note.id}/correct`, { body: 'Too late.' })).body.code).toBe('productions.report.submitted')
    const addendum = await req('POST', `${base(id)}/notes`, { body: 'The light was a fuse.' })
    expect(addendum.body.kind).toBe('addendum')
    expect((await report(id)).report.snapshot).toMatchObject({ acts: [{ act: 1, minutes: 60 }, { act: 2, minutes: 45 }], intervals: [{ after: 1, minutes: 15 }] })
    await expect(env.DB.prepare('UPDATE productions_report_notes SET body = ? WHERE id = ?').bind('x', note.id).run()).rejects.toThrow(/append-only/)
  })

  it('make each action note a task for its department, due on the next performance\'s day', async () => {
    const productionId = await production()
    const id = await performance(productionId, NIGHT)
    await performance(productionId, NIGHT + 24 * HOUR)
    await played(id)
    const [lx, set] = [await department('lighting'), await department('set')]
    await req('POST', `${base(id)}/notes`, { body: 'Refocus the special.', departmentTermId: lx, action: true })
    await req('POST', `${base(id)}/notes`, { body: 'Re-glue the door frame.', departmentTermId: set, action: true })
    await req('POST', `${base(id)}/notes`, { body: 'A quiet house.' })
    expect((await req('POST', `${base(id)}/submit`, {})).body).toMatchObject({ tasks: 2 })
    const tasks = await rows<{ title: string, department_term_id: string, due_on: string, from_note_id: string | null }>('SELECT title, department_term_id, due_on, from_note_id FROM productions_tasks WHERE production_id = ? ORDER BY sort', productionId)
    expect(tasks.map(t => [t.title, t.department_term_id, t.due_on])).toEqual([['Refocus the special.', lx, '2026-12-08'], ['Re-glue the door frame.', set, '2026-12-08']])
    expect(tasks.every(t => t.from_note_id)).toBe(true)
    expect((await req('GET', `/api/productions/${productionId}/show-reports`)).body.rows.map((r: { state: string }) => r.state)).toEqual(['submitted', 'none'])
  })
})

describe('the performance page (S6)', () => {
  it('has a Show report tab for someone who may read the report, and none for anyone else', async () => {
    const id = await performance(await production(), NIGHT)
    const tabs = async (actor: ReturnType<typeof person>) => (await req<{ tabs: { id: string }[] }>('GET', `/api/core/record-tabs?record=core.performance&id=${id}`, undefined, actor)).body.tabs.map(t => t.id)
    expect(await tabs(manager)).toContain('productions.show-report')
    expect(await tabs(staff)).not.toContain('productions.show-report')
  })
  it('is drawn in the performance\'s Reports tab (UI-48)', async () => {
    const id = await performance(await production(), NIGHT)
    const { body } = await req<{ tabs: { id: string, within?: string }[] }>('GET', `/api/core/record-tabs?record=core.performance&id=${id}`, undefined, manager)
    expect(body.tabs.find(t => t.id === 'productions.show-report')).toMatchObject({ within: 'reports' })
  })
})

describe('sending round (PD-32)', () => {
  it('sends a submitted report round once by hand while the setting is off', async () => {
    const id = await performance(await production(), NIGHT)
    await played(id)
    expect((await req('POST', `${base(id)}/distribute`, {})).body.code).toBe('productions.report.not-submitted')
    await req('POST', `${base(id)}/submit`, {})
    expect((await report(id)).report.distributedAt).toBeNull()
    expect((await req('POST', `${base(id)}/distribute`, {})).status).toBe(200)
    const sent = (await report(id)).report
    expect(sent.distributedAt).toEqual(expect.any(Number))
    expect(await rows('SELECT id FROM core_audit WHERE record_type = ? AND record_id = ? AND detail LIKE ?', 'productions.show-report', sent.id, '%distributed%')).toHaveLength(1)
    expect((await req('POST', `${base(id)}/distribute`, {})).body.code).toBe('productions.report.distributed')
  })
})

describe('reports:all-submitted (PD-16)', () => {
  it('holds once every played performance has a submitted report, whatever draft date is left over', async () => {
    const p = await production()
    const id = await performance(p, NIGHT)
    const venue = await req('POST', '/api/core/venues', { name: `Reports venue ${++n}` }, staff)
    const draft = await req('POST', `/api/core/productions/${p}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt: NIGHT + 24 * HOUR, endsAt: NIGHT + 26 * HOUR, capacity: 100 }, staff)
    expect(draft.status).toBe(200)
    await played(id)
    expect((await req('POST', `${base(id)}/submit`, {})).status).toBe(200)
    setClock(NIGHT + 30 * HOUR)
    expect((await inContext(() => ruleHoldsNow(p, 'reports:all-submitted')))?.holds).toBe(true)
    setClock(NIGHT - 10 * HOUR)
  })
})

describe('chasing (PD-33)', () => {
  it('chases a report still draft once it falls due, telling its writer once', async () => {
    const id = await performance(await production(), NIGHT)
    const writer = person(['productions.report.submit'])
    await req('PATCH', base(id), { summary: 'Draft only.' }, writer)
    setClock(NIGHT + 2 * HOUR + 13 * HOUR)
    await run(chaseReports)
    await run(chaseReports)
    expect(await rows("SELECT id FROM core_notifications WHERE type_key = 'productions.show-report.chase' AND account_id = ?", writer.accountId)).toHaveLength(1)
    setClock(NIGHT - 10 * HOUR)
  })
})
