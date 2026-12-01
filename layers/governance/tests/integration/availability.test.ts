// Governance in Availability (part 5; AV-29, F9): each body is a group of its post holders today, and a
// found time for it becomes a draft committee meeting, which replaces Availability's own arranged meeting.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { changeSetting, createUnit, newId, setClock, useDb } from '#kit'
import { env, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import targetsGet from '../../../availability/server/api/availability/targets/index.get'
import openPost from '../../../availability/server/api/availability/targets/[id]/open.post'
import arrangePost from '../../../availability/server/api/availability/meetings/index.post'
import bodyGroup from '../../server/contributions/availability.group/body'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
  'GET /api/availability/targets': targetsGet,
  'POST /api/availability/targets/:id/open': openPost,
  'POST /api/availability/meetings': arrangePost,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage']
const PLAN = ['availability.find.use', 'availability.meeting.arrange']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
const NOV_1 = Date.parse('2026-11-01T12:00:00Z')

type Actor = ReturnType<typeof person>
async function someone(abilities: string[], name: string): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return person(abilities, { accountId: id })
}
const admin = person(MANAGE)
async function req<T = any>(method: string, path: string, body?: object, actor: Actor = admin): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const ok = async <T = any>(p: Promise<{ status: number, body: T }>): Promise<T> => {
  const r = await p
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}

let n = 0
interface Committee { bodyId: string, group: string, secretary: Actor, member: Actor, former: Actor, outsider: Actor }
/** A body whose secretary runs its meetings, a plain member, a member whose term has ended, and someone else. */
async function committee(): Promise<Committee> {
  setClock(AUG_1)
  const name = `Planning committee ${++n}`
  const bodyId = (await ok(req('POST', '/api/governance/bodies', { name }))).id
  const postId = (await ok(req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `member-${n}`, name: `Member ${n}`, seats: 3, termRule: 'year_end' }))).id
  const secretary = await someone([...PLAN, 'governance.meeting.manage'], `Sec ${n}`)
  const member = await someone(PLAN, `Mem ${n}`)
  const former = await someone(PLAN, `For ${n}`)
  for (const h of [secretary, member, former]) await ok(req('POST', `/api/governance/posts/${postId}/terms`, { accountId: h.accountId, capacity: 'elected', startsOn: '2026-08-01' }))
  const [term] = await rows<{ id: string }>('SELECT id FROM governance_terms WHERE account_id = ?', former.accountId)
  await ok(req('POST', `/api/governance/terms/${term!.id}/end`, { endedOn: '2026-09-30', reason: 'resigned' }))
  setClock(NOV_1)
  return { bodyId, group: `governance.body:${bodyId}`, secretary, member, former, outsider: await someone(PLAN, `Out ${n}`) }
}

const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})

beforeAll(async () => {
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  await setModule('governance', true)
  await setModule('availability', true)
})
afterAll(async () => {
  setClock(undefined)
  await setModule('availability', false)
  await setModule('governance', false)
})

describe('a body as a group to plan for', () => {
  it('is its post holders today, planned for by them', async () => {
    const c = await committee()
    const members = await inContext(async () => (await useDb().all<{ id: string }>(sql`${await bodyGroup.members(c.group)}`)).map(r => r.id).sort())
    expect(members).toEqual([c.secretary.accountId, c.member.accountId].sort())
    expect(await inContext(() => bodyGroup.list(c.member.accountId!))).toContainEqual({ id: c.group, label: `Planning committee ${n}` })
    expect(await inContext(() => bodyGroup.list(c.former.accountId!))).not.toContainEqual(expect.objectContaining({ id: c.group }))
    expect(await inContext(() => bodyGroup.canPlan(c.member.accountId!, c.group))).toBe(true)
    expect(await inContext(() => bodyGroup.canPlan(c.outsider.accountId!, c.group))).toBe(false)
    expect(await inContext(() => bodyGroup.groupsOf(c.member.accountId!))).toEqual([{ id: c.group, label: `Planning committee ${n}`, plannedBy: 'Its members' }])
  })
})

describe('a committee meeting from a found time (AV-29, F9)', () => {
  it.skipIf(keptOff('availability'))('is offered to whoever runs the body\'s meetings, for that body alone', async () => {
    const c = await committee()
    const other = await committee()
    const offered = (actor: Actor, groups: string[]) => ok(req('GET', `/api/availability/targets?${groups.map(g => `groupIds=${g}`).join('&')}`, undefined, actor))
    expect(await offered(c.secretary, [c.group])).toMatchObject({ targets: expect.arrayContaining([{ id: 'governance.meeting', label: 'Committee meeting' }]), replacesMeeting: true })
    expect((await offered(c.member, [c.group])).targets).not.toContainEqual(expect.objectContaining({ id: 'governance.meeting' }))
    expect((await offered(c.secretary, [c.group, other.group])).targets).not.toContainEqual(expect.objectContaining({ id: 'governance.meeting' }))
    expect(await offered(c.secretary, [c.group, 'productions.team:pr_none'])).toMatchObject({ replacesMeeting: false })
  })

  it.skipIf(keptOff('availability'))('opens a draft meeting of the body at that time', async () => {
    const c = await committee()
    const { link } = await ok(req('POST', '/api/availability/targets/governance.meeting/open', { date: '2026-11-18', start: 1110, end: 1230, title: null, groupIds: [c.group], accountIds: [] }, c.secretary))
    const [made] = await rows<{ id: string, body_id: string, kind: string, title: string, state: string, starts_at: number, ends_at: number }>(
      'SELECT id, body_id, kind, title, state, starts_at, ends_at FROM governance_meetings WHERE body_id = ?', c.bodyId)
    expect(made).toMatchObject({ kind: 'ordinary', title: `Planning committee ${n} meeting`, state: 'draft', starts_at: Date.parse('2026-11-18T18:30:00Z'), ends_at: Date.parse('2026-11-18T20:30:00Z') })
    expect(link).toBe(`/console/governance/meetings/${made!.id}`)
    expect((await req('POST', '/api/availability/targets/governance.meeting/open', { date: '2026-11-18', start: 1110, end: 1230, title: null, groupIds: [c.group], accountIds: [] }, c.member)).status).toBe(403)
  })

  it.skipIf(keptOff('availability'))('replaces Availability\'s own arranged meeting for a body', async () => {
    const c = await committee()
    const refused = await req('POST', '/api/availability/meetings', { date: '2026-11-18', start: 1110, end: 1230, title: 'Committee', place: null, notes: null, groupIds: [c.group], accountIds: [], findId: null }, c.member)
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('availability.meeting.replaced')
    expect(await rows('SELECT 1 FROM availability_meetings WHERE title = \'Committee\'')).toEqual([])
  })
})
