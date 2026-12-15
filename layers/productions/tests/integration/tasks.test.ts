// Part 8, tasks: templates apply once and date themselves from the performances, follow them when they
// move, are ticked by their owners only and once, and close themselves from what Productions and core know.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import schedulePerformance from '../../../core/server/api/core/performances/[id]/schedule.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import followPerformances from '../../server/listeners/follow-performances'
import followProduction from '../../server/listeners/follow-production'
import followDocuments from '../../server/listeners/follow-documents'
import followCalls from '../../server/listeners/follow-calls'
import followEntries from '../../server/listeners/follow-entries'
import { rightsSecuredCheck } from '../../server/publish-guard'
import overdueGet from '../../server/api/productions/overdue.get'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import leavePost from '../../server/api/productions/[id]/team/[member]/leave.post'
import templatesGet from '../../server/api/productions/templates/index.get'
import templatesPost from '../../server/api/productions/templates/index.post'
import itemsPost from '../../server/api/productions/templates/[id]/items/index.post'
import templateGet from '../../server/api/productions/templates/[id]/index.get'
import itemPatch from '../../server/api/productions/templates/[id]/items/[item].patch'
import itemDelete from '../../server/api/productions/templates/[id]/items/[item].delete'
import orderPut from '../../server/api/productions/templates/[id]/items/order.put'
import tasksGet from '../../server/api/productions/[id]/tasks/index.get'
import tasksPost from '../../server/api/productions/[id]/tasks/index.post'
import applyPost from '../../server/api/productions/[id]/tasks/apply.post'
import tickPost from '../../server/api/productions/[id]/tasks/[task]/tick.post'
import taskPatch from '../../server/api/productions/[id]/tasks/[task]/index.patch'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'POST /api/core/performances/:id/schedule': schedulePerformance,
  'POST /api/core/venues': createVenue,
  'POST /api/productions/:id/team': teamPost,
  'POST /api/productions/:id/team/:member/leave': leavePost,
  'GET /api/productions/templates': templatesGet,
  'POST /api/productions/templates': templatesPost,
  'POST /api/productions/templates/:id/items': itemsPost,
  'GET /api/productions/templates/:id': templateGet,
  'PATCH /api/productions/templates/:id/items/:item': itemPatch,
  'DELETE /api/productions/templates/:id/items/:item': itemDelete,
  'PUT /api/productions/templates/:id/items/order': orderPut,
  'GET /api/productions/:id/tasks': tasksGet,
  'POST /api/productions/:id/tasks': tasksPost,
  'POST /api/productions/:id/tasks/apply': applyPost,
  'POST /api/productions/:id/tasks/:task/tick': tickPost,
  'PATCH /api/productions/:id/tasks/:task': taskPatch,
  'GET /api/productions/overdue': overdueGet,
})
const lead = person(['core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'productions.team.manage', 'productions.task.manage', 'productions.template.manage'])

async function req<T = any>(method: string, path: string, body?: object, actor = lead): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, Date.now()).run()
  return id
}
let n = 0
async function production(): Promise<string> {
  const { body } = await req('POST', '/api/core/productions', { title: `Tasks ${++n}`, kind: 'visiting' })
  return body.id
}
async function performance(productionId: string, startsAt: number): Promise<string> {
  const venue = await req('POST', '/api/core/venues', { name: `Tasks venue ${++n}` })
  const made = await req('POST', `/api/core/productions/${productionId}/performances`, { venueId: venue.body.venueId, spaceId: venue.body.spaceId, startsAt, capacity: 100 })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${made.body.id}/schedule`, {})).status).toBe(200)
  return made.body.id
}
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE seed_key = ?', name))[0]!.id
const as = (accountId: string) => person([], { accountId })
const listen = (handler: typeof followPerformances, name: string, payload: object) => inContext(async () => {
  const unit = createUnit()
  await handler({ name, payload } as never, unit.view())
  await unit.commit()
})
const task = (id: string) => rows<{ state: string, due_on: string | null, due_pinned: number, closed_by_rule: number, done_by: string | null }>('SELECT state, due_on, due_pinned, closed_by_rule, done_by FROM productions_tasks WHERE id = ?', id).then(r => r[0]!)

async function template(items: object[]): Promise<string> {
  const made = await req('POST', '/api/productions/templates', { name: `Template ${++n}` })
  for (const item of items) expect((await req('POST', `/api/productions/templates/${made.body.id}/items`, item)).status).toBe(200)
  return made.body.id
}

beforeAll(async () => {
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'productions.team-member': ['productions.team.view', 'productions.task.work'], 'productions.team-lead': ['productions.task.manage'] }) })
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => resetRateLimits())

describe('production templates (PD-11, PD-12)', () => {
  it('seeds Main house play as the default for the theatre\'s own productions', async () => {
    const { body } = await req('GET', '/api/productions/templates')
    expect(body.templates).toEqual([expect.objectContaining({ name: 'Main house play', defaultForKind: 'own', items: 12 })])
  })

  it('refuses a second default for a kind and a "closes when" it does not know, and keeps one whose module is off', async () => {
    expect((await req('POST', '/api/productions/templates', { name: 'Another', defaultForKind: 'own' })).body.code).toBe('productions.template.default-taken')
    const id = (await req('POST', '/api/productions/templates', { name: `Rules ${++n}` })).body.id
    const bad = await req('POST', `/api/productions/templates/${id}/items`, { kind: 'task', title: 'X', anchor: 'created', offsetDays: 0, closesWhen: 'moon:full' })
    expect(bad.body.code).toBe('productions.rule.unknown')
    expect((await req('POST', `/api/productions/templates/${id}/items`, { kind: 'milestone', title: 'Dress', anchor: 'first-performance', offsetDays: -1, closesWhen: 'call:dress' })).status).toBe(200)
  })

  it('edits, orders and removes items; a task made from a removed item stays', async () => {
    const id = await template([{ kind: 'task', title: 'First', anchor: 'created', offsetDays: 0 }, { kind: 'task', title: 'Second', anchor: 'created', offsetDays: 1 }])
    const items = async () => (await req('GET', `/api/productions/templates/${id}`)).body.template.itemList as { id: string, title: string, offsetDays: number }[]
    const [first, second] = await items()
    expect((await req('PATCH', `/api/productions/templates/${id}/items/${first!.id}`, { offsetDays: 3 })).status).toBe(200)
    expect((await req('PUT', `/api/productions/templates/${id}/items/order`, { ids: [second!.id, first!.id] })).status).toBe(200)
    expect((await items()).map(i => [i.title, i.offsetDays])).toEqual([['Second', 1], ['First', 3]])
    const productionId = await production()
    expect((await req('POST', `/api/productions/${productionId}/tasks/apply`, { templateId: id })).status).toBe(200)
    expect((await req('DELETE', `/api/productions/templates/${id}/items/${first!.id}`)).status).toBe(200)
    expect((await items()).map(i => i.title)).toEqual(['Second'])
    expect((await rows('SELECT title FROM productions_tasks WHERE production_id = ? ORDER BY title', productionId)).map(r => (r as { title: string }).title)).toEqual(['First', 'Second'])
  })

  it('applies once, dated from the first performance\'s show day; undated without performances', async () => {
    const p = await production()
    const t = await template([
      { kind: 'task', title: 'Book the get-in', anchor: 'first-performance', offsetDays: -14 },
      { kind: 'milestone', title: 'Get-out', anchor: 'last-performance', offsetDays: 0 },
    ])
    expect((await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: t })).body).toEqual({ made: 2 })
    expect((await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: t })).body).toEqual({ made: 0 })
    expect((await rows('SELECT due_on FROM productions_tasks WHERE production_id = ?', p)).map((r: any) => r.due_on)).toEqual([null, null])
    await performance(p, Date.UTC(2027, 2, 4, 19, 30))
    await performance(p, Date.UTC(2027, 2, 6, 19, 30))
    await listen(followPerformances, 'core.performance.scheduled', { productionId: p })
    const { body } = await req('GET', `/api/productions/${p}/tasks`)
    expect(body.tasks.map((x: any) => [x.title, x.dueOn])).toEqual([['Book the get-in', '2027-02-18'], ['Get-out', '2027-03-06']])
    expect(body.weekEnds > body.today && Array.isArray(body.departments)).toBe(true)
  })

  it('applies the kind\'s default by itself when a production gains its first performance', async () => {
    const { body } = await req('POST', '/api/core/productions', { title: `Own ${++n}`, kind: 'own' })
    await performance(body.id, Date.UTC(2027, 4, 10, 19, 30))
    await listen(followPerformances, 'core.performance.scheduled', { productionId: body.id })
    expect(await rows('SELECT id FROM productions_tasks WHERE production_id = ?', body.id)).toHaveLength(12)
  })
})

describe('dates follow the performances (PD-13)', () => {
  it('moves every open unpinned task, and leaves pinned and done ones', async () => {
    const p = await production()
    const perf = await performance(p, Date.UTC(2027, 5, 10, 19, 30))
    const t = await template([{ kind: 'task', title: 'Follows', anchor: 'first-performance', offsetDays: -7 }, { kind: 'task', title: 'Done already', anchor: 'first-performance', offsetDays: -7 }])
    await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: t })
    const pinned = (await req('POST', `/api/productions/${p}/tasks`, { title: 'Typed date', dueOn: '2027-06-01' })).body.id
    const [follows, done] = (await rows<{ id: string }>('SELECT id FROM productions_tasks WHERE production_id = ? AND template_item_id IS NOT NULL ORDER BY sort', p)).map(r => r.id)
    await req('POST', `/api/productions/${p}/tasks/${done}/tick`, { to: 'done' })
    await env.DB.prepare('UPDATE core_performances SET operating_day = \'2027-06-17\' WHERE id = ?').bind(perf).run()
    await listen(followPerformances, 'core.performance.rescheduled', { productionId: p })
    expect((await task(follows!)).due_on).toBe('2027-06-10')
    expect((await task(done!)).due_on).toBe('2027-06-03')
    expect((await task(pinned)).due_on).toBe('2027-06-01')
  })

  it('unpins a task whose typed date is cleared, so it follows the performances again', async () => {
    const p = await production()
    const perf = await performance(p, Date.UTC(2027, 5, 10, 19, 30))
    await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: await template([{ kind: 'task', title: 'Cleared', anchor: 'first-performance', offsetDays: -7 }]) })
    const [id] = (await rows<{ id: string }>('SELECT id FROM productions_tasks WHERE production_id = ?', p)).map(r => r.id)
    expect((await req('PATCH', `/api/productions/${p}/tasks/${id}`, { dueOn: '2027-05-01' })).status).toBe(200)
    expect((await task(id!)).due_pinned).toBe(1)
    expect((await req('PATCH', `/api/productions/${p}/tasks/${id}`, { dueOn: null })).status).toBe(200)
    expect((await task(id!)).due_pinned).toBe(0)
    await env.DB.prepare('UPDATE core_performances SET operating_day = \'2027-06-17\' WHERE id = ?').bind(perf).run()
    await listen(followPerformances, 'core.performance.rescheduled', { productionId: p })
    expect((await task(id!)).due_on).toBe('2027-06-10')
  })
})

describe('ticking (PD-15)', () => {
  it('lets the owner by position tick, refuses another position, and records one of two ticks', async () => {
    const p = await production()
    const [sm, lx] = [await account('Rae Stone'), await account('Sid Vale')]
    await req('POST', `/api/productions/${p}/team`, { accountId: sm, positionId: await position('stage-manager') })
    await req('POST', `/api/productions/${p}/team`, { accountId: lx, positionId: await position('lighting-designer') })
    const id = (await req('POST', `/api/productions/${p}/tasks`, { title: 'Prompt copy', ownerPositionId: await position('deputy-stage-manager') })).body.id
    expect((await req('POST', `/api/productions/${p}/tasks/${id}/tick`, { to: 'done' }, as(lx))).body.code).toBe('productions.task.not-yours')
    const mine = (await req('POST', `/api/productions/${p}/tasks`, { title: 'Sign the rig plan', ownerPositionId: await position('lighting-designer') })).body.id
    expect((await req('POST', `/api/productions/${p}/tasks/${mine}/tick`, { to: 'done' }, as(lx))).status).toBe(200)
    expect((await req('POST', `/api/productions/${p}/tasks/${mine}/tick`, { to: 'done' })).body.code).toBe('productions.task.already-closed')
    expect((await task(mine)).done_by).toBe(lx)
    expect((await req('POST', `/api/productions/${p}/tasks/${id}/tick`, { to: 'not-needed' })).status).toBe(422)
    expect((await req('POST', `/api/productions/${p}/tasks/${id}/tick`, { to: 'not-needed', reason: 'No DSM on this show' })).status).toBe(200)
  })
})

describe('closing by rule (PD-16, PD-17)', () => {
  it('closes team:<position> when someone takes it, reopens when the last holder leaves, and a hand reopening waits', async () => {
    const p = await production()
    const sm = await position('stage-manager')
    const id = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Stage manager found', closesWhen: `team:${sm}` })).body.id
    const [tia, uma] = [await account('Tia Moss'), await account('Uma Bell')]
    const joined = await req('POST', `/api/productions/${p}/team`, { accountId: tia, positionId: sm })
    expect(await task(id)).toMatchObject({ state: 'done', closed_by_rule: 1 })
    await req('POST', `/api/productions/${p}/team/${joined.body.teamMemberId}/leave`, {})
    expect(await task(id)).toMatchObject({ state: 'open', closed_by_rule: 0 })
    await req('POST', `/api/productions/${p}/team`, { accountId: uma, positionId: sm })
    await req('POST', `/api/productions/${p}/tasks/${id}/tick`, { to: 'open' })
    await req('POST', `/api/productions/${p}/team`, { accountId: tia, positionId: await position('producer') })
    expect((await task(id)).state).toBe('open')
  })

  it('closes a task added or changed by hand at once when its reference already holds, as a template\'s would', async () => {
    const p = await production()
    await env.DB.prepare('UPDATE core_productions SET state = \'published\' WHERE id = ?').bind(p).run()
    const added = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Published', closesWhen: 'core:published' })).body.id
    expect(await task(added)).toMatchObject({ state: 'done', closed_by_rule: 1 })
    const changed = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Later published' })).body.id
    expect((await task(changed)).state).toBe('open')
    expect((await req('PATCH', `/api/productions/${p}/tasks/${changed}`, { closesWhen: 'core:published' })).status).toBe(200)
    expect(await task(changed)).toMatchObject({ state: 'done', closed_by_rule: 1 })
  })

  it('closes core:published on publishing and reopens on withdrawal; a reference whose module is off never closes', async () => {
    const p = await production()
    const published = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Published', closesWhen: 'core:published' })).body.id
    const dress = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Dress', closesWhen: 'call:dress' })).body.id
    await env.DB.prepare('UPDATE core_productions SET state = \'published\' WHERE id = ?').bind(p).run()
    await listen(followProduction, 'core.production.published', { productionId: p })
    expect((await task(published)).state).toBe('done')
    await listen(followProduction, 'core.production.withdrawn', { productionId: p })
    expect((await task(published)).state).toBe('open')
    const { body } = await req('GET', `/api/productions/${p}/tasks`)
    expect(body.tasks.find((x: any) => x.id === dress)).toMatchObject({ state: 'open', ruleAvailable: false })
  })

  it('closes document:productions.risk-assessment on sign-off and reopens it when the document lapses', async () => {
    const p = await production()
    const other = await production()
    const risk = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Risk assessment', closesWhen: 'document:productions.risk-assessment' })).body.id
    const elsewhere = (await req('POST', `/api/productions/${other}/tasks`, { kind: 'milestone', title: 'Risk assessment', closesWhen: 'document:productions.risk-assessment' })).body.id
    const doc = { documentId: 'gdoc_risk', kind: 'productions.risk-assessment', recordType: 'core.production', recordId: p }
    await listen(followDocuments, 'governance.document.signed-off', { ...doc, versionId: 'gdv_1', signedAt: Date.now() })
    expect(await task(risk)).toMatchObject({ state: 'done', closed_by_rule: 1 })
    expect((await task(elsewhere)).state).toBe('open')
    await listen(followDocuments, 'governance.document.lapsed', doc)
    expect(await task(risk)).toMatchObject({ state: 'open', closed_by_rule: 0 })
  })

  it('closes call:technical when a technical call is published and reopens it only when the last one is cancelled (PD-18)', async () => {
    const p = await production()
    const tech = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Technical rehearsal', closesWhen: 'call:technical' })).body.id
    const dress = (await req('POST', `/api/productions/${p}/tasks`, { kind: 'milestone', title: 'Dress', closesWhen: 'call:dress' })).body.id
    const call = (callId: string) => ({ callId, productionId: p, kindSlug: 'technical' })
    await listen(followCalls, 'rehearsals.call.published', { ...call('rcal_one'), startsAt: 0, endsAt: 1, sheetId: null })
    expect(await task(tech)).toMatchObject({ state: 'done', closed_by_rule: 1 })
    expect((await task(dress)).state).toBe('open')
    await listen(followCalls, 'rehearsals.call.cancelled', { ...call('rcal_one'), kindRemains: true })
    expect((await task(tech)).state).toBe('done')
    await listen(followCalls, 'rehearsals.call.cancelled', { ...call('rcal_two'), kindRemains: false })
    expect(await task(tech)).toMatchObject({ state: 'open', closed_by_rule: 0 })
  })
})

describe('UI/UX pass 3 (PD-47, PD-48, PD-50)', () => {
  it('names the tasks a second template would make twice, and skips them when asked (PD-47)', async () => {
    const p = await production()
    const main = await template([{ kind: 'task', title: 'Get-in', anchor: 'created', offsetDays: 0 }, { kind: 'task', title: 'Tech', anchor: 'created', offsetDays: 1 }])
    const studio = await template([{ kind: 'task', title: 'get-in', anchor: 'created', offsetDays: 0 }, { kind: 'task', title: 'Dress', anchor: 'created', offsetDays: 2 }])
    expect((await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: main })).body).toEqual({ made: 2 })
    const listed = (await req('GET', `/api/productions/${p}/tasks`)).body.templates
    expect(listed.find((x: any) => x.id === studio).duplicates).toEqual(['get-in'])
    expect(listed.find((x: any) => x.id === main).duplicates).toEqual([])
    expect((await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: studio, skipDuplicates: true })).body).toEqual({ made: 1 })
    expect((await rows<{ title: string }>('SELECT title FROM productions_tasks WHERE production_id = ? ORDER BY title', p)).map(r => r.title)).toEqual(['Dress', 'Get-in', 'Tech'])
    // Left unasked, applying makes every item, as before.
    expect((await req('POST', `/api/productions/${p}/tasks/apply`, { templateId: studio })).body).toEqual({ made: 1 })
  })

  it('lists the productions most behind for the home card, each only for somebody who may see its tasks (PD-48)', async () => {
    const [behind, worse] = [await production(), await production()]
    const late = (p: string, title: string) => req('POST', `/api/productions/${p}/tasks`, { kind: 'task', title, dueOn: '2020-01-01' })
    await late(behind, 'Posters')
    await late(worse, 'Flyers')
    await late(worse, 'Props')
    const { body } = await req('GET', '/api/productions/overdue')
    const mine = body.productions.filter((x: any) => [behind, worse].includes(x.productionId))
    expect(mine.map((x: any) => [x.productionId, x.count])).toEqual([[worse, 2], [behind, 1]])
    expect(body.productions.length).toBeLessThanOrEqual(3)
    expect((await req('GET', '/api/productions/overdue', undefined, person([]))).body.productions).toEqual([])
  })

  it('makes the rights task not needed for a proposal that needs no rights, and still applies the default template (PD-50)', async () => {
    const own = async () => (await req('POST', '/api/core/productions', { title: `Own ${++n}`, kind: 'own' })).body.id as string
    const [newWriting, published] = [await own(), await own()]
    await listen(followEntries, 'programme-planning.entry.accepted', { entryId: 'ppen_new', productionId: newWriting, rightsStatus: 'none-needed' })
    await listen(followEntries, 'programme-planning.entry.accepted', { entryId: 'ppen_pub', productionId: published, rightsStatus: 'needed' })
    // Both of the template's items that wait on the rights: the task and its milestone.
    expect(await rows('SELECT title, state, not_needed_reason FROM productions_tasks WHERE production_id = ? ORDER BY sort', newWriting)).toEqual([
      { title: 'Apply for the rights', state: 'not-needed', not_needed_reason: 'new writing, per the proposal' },
      { title: 'Rights secured', state: 'not-needed', not_needed_reason: 'new writing, per the proposal' },
    ])
    expect(await rows('SELECT id FROM productions_tasks WHERE production_id = ?', published)).toEqual([])
    await performance(newWriting, Date.UTC(2027, 5, 10, 19, 30))
    await listen(followPerformances, 'core.performance.scheduled', { productionId: newWriting })
    const made = await rows<{ title: string, state: string }>('SELECT title, state FROM productions_tasks WHERE production_id = ?', newWriting)
    expect(made).toHaveLength(12)
    expect(made.filter(x => x.title === 'Apply for the rights')).toEqual([{ title: 'Apply for the rights', state: 'not-needed' }])
    // An ordinary tick: a lead reopens it like any other.
    const rights = (await rows<{ id: string }>('SELECT id FROM productions_tasks WHERE production_id = ? AND title = \'Apply for the rights\'', newWriting))[0]!.id
    expect((await req('POST', `/api/productions/${newWriting}/tasks/${rights}/tick`, { to: 'open' })).status).toBe(200)
    expect((await task(rights)).state).toBe('open')
  })

  it('still applies the default template when a lead reopened the rights task before the first performance (PD-50)', async () => {
    const changed = (await req('POST', '/api/core/productions', { title: `Own ${++n}`, kind: 'own' })).body.id as string
    await listen(followEntries, 'programme-planning.entry.accepted', { entryId: 'ppen_changed', productionId: changed, rightsStatus: 'none-needed' })
    const rights = (await rows<{ id: string }>('SELECT id FROM productions_tasks WHERE production_id = ? AND title = \'Apply for the rights\'', changed))[0]!.id
    expect((await req('POST', `/api/productions/${changed}/tasks/${rights}/tick`, { to: 'open' })).status).toBe(200)
    await performance(changed, Date.UTC(2027, 5, 12, 19, 30))
    await listen(followPerformances, 'core.performance.scheduled', { productionId: changed })
    const made = await rows<{ title: string, state: string }>('SELECT title, state FROM productions_tasks WHERE production_id = ?', changed)
    expect(made).toHaveLength(12)
    expect(made.filter(x => x.title === 'Apply for the rights')).toEqual([{ title: 'Apply for the rights', state: 'open' }])
  })

  it('makes a licence from what the accepted entry said about the rights (rule 87, PD-21)', async () => {
    const made = async (kind: string, rightsStatus: string) => {
      const title = `Entry ${++n}`
      const id = (await req('POST', '/api/core/productions', { title, kind })).body.id as string
      await listen(followEntries, 'programme-planning.entry.accepted', { entryId: `ppen_${n}`, productionId: id, rightsStatus })
      return { id, title, licences: await rows('SELECT work_title, kind, state, not_needed_reason FROM productions_licences WHERE production_id = ?', id) }
    }
    const needed = await made('own', 'needed')
    expect(needed.licences).toEqual([{ work_title: needed.title, kind: 'performance', state: 'to-apply', not_needed_reason: null }])
    const none = await made('own', 'none-needed')
    expect(none.licences).toEqual([{ work_title: none.title, kind: 'performance', state: 'not-needed', not_needed_reason: 'original-work' }])
    const visiting = await made('visiting', 'held-by-company')
    expect(visiting.licences).toEqual([{ work_title: visiting.title, kind: 'performance', state: 'held-by-company', not_needed_reason: null }])
    // Held-by-company is only for a visiting company or a hire, as on Add; unknown makes nothing, and the readiness line asks.
    expect((await made('own', 'held-by-company')).licences).toEqual([])
    const unknown = await made('own', 'unknown')
    expect(unknown.licences).toEqual([])
    expect(await inContext(() => rightsSecuredCheck.check(unknown.id))).toMatchObject({ done: false, sentence: 'Rights not secured', needed: true })
  })

  it('makes the rights tasks once when acceptance is heard twice in one batch', async () => {
    const twice = (await req('POST', '/api/core/productions', { title: `Own ${++n}`, kind: 'own' })).body.id as string
    await inContext(async () => {
      const unit = createUnit()
      const accepted = { name: 'programme-planning.entry.accepted', payload: { entryId: 'ppen_twice', productionId: twice, rightsStatus: 'none-needed' } }
      await followEntries(accepted as never, unit.view())
      await followEntries(accepted as never, unit.view())
      await unit.commit()
    })
    expect(await rows('SELECT title FROM productions_tasks WHERE production_id = ? ORDER BY sort', twice)).toEqual([{ title: 'Apply for the rights' }, { title: 'Rights secured' }])
    expect(await rows('SELECT state FROM productions_licences WHERE production_id = ?', twice)).toEqual([{ state: 'not-needed' }])
  })
})
