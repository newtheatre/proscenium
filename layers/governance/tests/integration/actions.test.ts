// Governance's actions (GV-29; test plan "Actions"): one owner, a post's actions following its holder,
// closing once, "Needs a new owner", reminders once per due date and one overdue digest a day.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import meetingsPost from '../../server/api/governance/meetings/index.post'
import meetingGet from '../../server/api/governance/meetings/[id].get'
import draftGet from '../../server/api/governance/meetings/[id]/minutes-draft.get'
import actionsGet from '../../server/api/governance/actions/index.get'
import mineGet from '../../server/api/governance/actions/mine.get'
import myActionsCount from '../../server/contributions/core.count/my-actions'
import overdueCount from '../../server/contributions/core.count/actions-overdue'
import actionsPost from '../../server/api/governance/actions/index.post'
import actionPatch from '../../server/api/governance/actions/[id].patch'
import closePost from '../../server/api/governance/actions/[id]/close.post'
import openActionsSection from '../../server/contributions/governance.handover-section/actions'
import actionReminders from '../../server/tasks/action-reminders'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
  'POST /api/governance/meetings': meetingsPost,
  'GET /api/governance/meetings/:id': meetingGet,
  'GET /api/governance/meetings/:id/minutes-draft': draftGet,
  'GET /api/governance/actions': actionsGet,
  'GET /api/governance/actions/mine': mineGet,
  'POST /api/governance/actions': actionsPost,
  'PATCH /api/governance/actions/:id': actionPatch,
  'POST /api/governance/actions/:id/close': closePost,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage', 'governance.meeting.manage']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
const NOV_1 = Date.parse('2026-11-01T12:00:00Z')
const DAY = 86_400_000

type Actor = ReturnType<typeof person>
async function someone(abilities: string[] = [], name = 'Someone'): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return person(abilities, { accountId: id })
}
let manager: Actor

async function req<T = any>(method: string, path: string, body?: object, actor: Actor = manager): Promise<{ status: number, body: T }> {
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
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})
const notices = (type: string, accountId: string) => rows('SELECT 1 FROM core_notifications WHERE type_key = ? AND account_id = ?', type, accountId)
const runTask = () => inContext(async () => actionReminders(createUnit().view(), { dueAt: Date.now() }))

let n = 0
interface Committee { bodyId: string, postId: string, holder: Actor, holderTerm: string, member: Actor }
async function committee(): Promise<Committee> {
  setClock(AUG_1)
  const bodyId = (await ok(req('POST', '/api/governance/bodies', { name: `Action committee ${++n}` }))).id
  const postId = (await ok(req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `treasurer-${n}`, name: `Treasurer ${n}`, termRule: 'year_end' }))).id
  const other = (await ok(req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `ordinary-${n}`, name: `Ordinary member ${n}`, termRule: 'year_end' }))).id
  const holder = await someone(['governance.meeting.view'], `Tara ${n}`)
  const member = await someone(['governance.meeting.view'], `Milo ${n}`)
  const holderTerm = (await ok(req('POST', `/api/governance/posts/${postId}/terms`, { accountId: holder.accountId, capacity: 'elected', startsOn: '2026-08-01' }))).id
  await ok(req('POST', `/api/governance/posts/${other}/terms`, { accountId: member.accountId, capacity: 'elected', startsOn: '2026-08-01' }))
  setClock(NOV_1)
  return { bodyId, postId, holder, holderTerm, member }
}

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = await someone(MANAGE, 'Secretary')
})
beforeEach(() => {
  resetRateLimits()
  setClock(NOV_1)
})
afterAll(() => setClock(undefined))

describe('giving actions (GV-29.1, 29.2, X1)', () => {
  it('gives a post\'s action to whoever holds it, from a meeting and its item, and lists it there', async () => {
    const c = await committee()
    const meetingId = (await ok(req('POST', '/api/governance/meetings', { bodyId: c.bodyId, kind: 'ordinary', title: 'November', startsAt: NOV_1 + DAY, endsAt: NOV_1 + DAY + 3_600_000 }))).id
    const itemId = (await ok(req('GET', `/api/governance/meetings/${meetingId}`))).items[2].id
    const id = (await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, meetingId, itemId, words: 'Get three quotes for the new lights', ownerPostId: c.postId, dueOn: '2026-11-20' }))).id
    expect(await notices('governance.action-assigned', c.holder.accountId!)).toHaveLength(1)
    expect(await rows('SELECT 1 FROM core_events WHERE name = ? AND record_id = ?', 'governance.action.assigned', id)).toHaveLength(1)
    expect((await ok(req('GET', '/api/governance/actions/mine', undefined, c.holder))).actions.map((a: { id: string }) => a.id)).toEqual([id])
    expect((await ok(req('GET', '/api/governance/actions/mine', undefined, c.member))).actions).toEqual([])
    expect(await inContext(() => myActionsCount.value(c.holder as never))).toBe(1)
    expect(await inContext(() => myActionsCount.value(c.member as never))).toBe(0)
    const detail = await ok(req('GET', `/api/governance/meetings/${meetingId}`))
    expect(detail.actions.map((a: { id: string, owner: string }) => [a.id, a.owner])).toEqual([[id, `Treasurer ${n}`]])
    expect(detail.arising.map((a: { id: string }) => a.id)).toEqual([id])
    expect((await ok(req('GET', `/api/governance/meetings/${meetingId}/minutes-draft`))).markdown).toContain('- Get three quotes for the new lights')
  })

  it('refuses two owners or none, an item of another meeting, and someone who does not run the meetings', async () => {
    const c = await committee()
    expect((await req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Both', ownerPostId: c.postId, ownerAccountId: c.member.accountId })).status).toBe(422)
    expect((await req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Neither' })).status).toBe(422)
    expect((await req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Stray', ownerPostId: c.postId, meetingId: 'gvm_nope', itemId: 'gva_nope' })).status).toBe(422)
    expect((await req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Mine', ownerAccountId: c.member.accountId }, c.member)).status).toBe(403)
  })
})

describe('closing (GV-29.3, X2)', () => {
  it('lets the owner or a post holder close it once, with a note, and nobody else', async () => {
    const c = await committee()
    const personal = (await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Book the room', ownerAccountId: c.member.accountId }))).id
    const posted = (await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Pay the invoice', ownerPostId: c.postId }))).id
    expect((await req('POST', `/api/governance/actions/${personal}/close`, { state: 'done' }, c.holder)).status).toBe(403)
    await ok(req('POST', `/api/governance/actions/${personal}/close`, { state: 'done', note: 'Booked the studio' }, c.member))
    expect((await req('POST', `/api/governance/actions/${personal}/close`, { state: 'dropped' }, c.member)).status).toBe(409)
    expect((await req('PATCH', `/api/governance/actions/${personal}`, { words: 'Changed' })).status).toBe(409)
    await ok(req('POST', `/api/governance/actions/${posted}/close`, { state: 'dropped' }, c.holder))
    const states = await rows<{ id: string, state: string, note: string | null }>('SELECT id, state, close_note AS note FROM governance_actions WHERE id IN (?, ?) ORDER BY id', personal, posted)
    expect(states).toEqual([{ id: personal, state: 'done', note: 'Booked the studio' }, { id: posted, state: 'dropped', note: null }].sort((a, b) => a.id.localeCompare(b.id)))
    expect(await rows('SELECT 1 FROM core_events WHERE name = ? AND record_id = ?', 'governance.action.closed', personal)).toHaveLength(1)
  })
})

describe('owners leaving (GV-29.5, X4)', () => {
  it('shows a person\'s action as needing a new owner once they hold no post of the body, and moves it on asking', async () => {
    const c = await committee()
    const id = (await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Write the report', ownerAccountId: c.holder.accountId }))).id
    const listed = async () => (await ok(req('GET', '/api/governance/actions'))).actions.find((a: { id: string }) => a.id === id)
    expect(await listed()).toMatchObject({ needsNewOwner: false })
    await ok(req('POST', `/api/governance/terms/${c.holderTerm}/end`, { endedOn: '2026-10-31', reason: 'resigned' }, { ...manager, reassertedAt: NOV_1 }))
    expect(await listed()).toMatchObject({ needsNewOwner: true, state: 'open' })
    await ok(req('PATCH', `/api/governance/actions/${id}`, { ownerAccountId: c.member.accountId }))
    expect(await listed()).toMatchObject({ needsNewOwner: false, ownerAccountId: c.member.accountId })
    expect(await notices('governance.action-assigned', c.member.accountId!)).toHaveLength(1)
  })
})

describe('reminders and the overdue digest (X3)', () => {
  it('reminds once before the due date and sends one digest a day once overdue', async () => {
    const c = await committee()
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Renew the licence', ownerAccountId: c.member.accountId, dueOn: '2026-11-05' }))
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Order programmes', ownerAccountId: c.member.accountId, dueOn: '2026-11-06' }))
    const member = c.member.accountId!
    await runTask()
    expect(await notices('governance.action-reminder', member)).toHaveLength(0)
    setClock(NOV_1 + DAY)
    await runTask()
    await runTask()
    expect(await notices('governance.action-reminder', member)).toHaveLength(1)
    setClock(NOV_1 + 2 * DAY)
    await runTask()
    expect(await notices('governance.action-reminder', member)).toHaveLength(2)
    setClock(NOV_1 + 6 * DAY)
    await runTask()
    await runTask()
    expect(await notices('governance.actions-overdue', member)).toHaveLength(1)
    setClock(NOV_1 + 7 * DAY)
    await runTask()
    expect(await notices('governance.actions-overdue', member)).toHaveLength(2)
  })
})

describe('the console\'s home (GV-29)', () => {
  it('counts overdue actions for whoever runs the meetings, and none for anyone else', async () => {
    const c = await committee()
    const before = await inContext(() => overdueCount.value(manager as never))
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Overdue one', ownerPostId: c.postId, dueOn: '2026-10-01' }))
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Not yet due', ownerPostId: c.postId, dueOn: '2026-12-01' }))
    expect(await inContext(() => overdueCount.value(manager as never))).toBe(before + 1)
    expect(await inContext(() => overdueCount.value(c.member as never))).toBe(0)
  })
})

describe('the handover pack (GV-29.4)', () => {
  it('counts a post\'s open and overdue actions, without their words', async () => {
    const c = await committee()
    expect(await inContext(() => openActionsSection.render({ postId: c.postId, committeeYear: { from: '2026-08-01', to: '2027-07-31' } }))).toBeNull()
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Late one', ownerPostId: c.postId, dueOn: '2026-10-01' }))
    await ok(req('POST', '/api/governance/actions', { bodyId: c.bodyId, words: 'Later one', ownerPostId: c.postId }))
    const section = await inContext(() => openActionsSection.render({ postId: c.postId, committeeYear: { from: '2026-08-01', to: '2027-07-31' } }))
    expect(section!.blocks[0]).toEqual({ kind: 'figures', rows: [{ label: 'Open actions', value: 2 }, { label: 'Overdue', value: 1 }] })
    expect(JSON.stringify(section)).not.toContain('Late one')
  })
})
