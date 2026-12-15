// Governance's meetings (GV-23; test plan "Meetings"): drafts, the agenda and its late reason, apologies,
// attendance and quorum, minutes opened when held and approved by sign-off, and cancelling.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import bodyPatch from '../../server/api/governance/bodies/[id].patch'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import meetingsGet from '../../server/api/governance/meetings/index.get'
import meetingsPost from '../../server/api/governance/meetings/index.post'
import meetingGet from '../../server/api/governance/meetings/[id].get'
import meetingPatch from '../../server/api/governance/meetings/[id].patch'
import optionsGet from '../../server/api/governance/meetings/options.get'
import myMeetingsGet from '../../server/api/governance/meetings/mine.get'
import myMeetingsCount from '../../server/contributions/core.count/my-meetings'
import homeCount from '../../server/contributions/core.count/committee-home'
import itemsPost from '../../server/api/governance/meetings/[id]/items.post'
import itemPatch from '../../server/api/governance/meetings/[id]/items/[itemId].patch'
import itemDelete from '../../server/api/governance/meetings/[id]/items/[itemId].delete'
import orderPut from '../../server/api/governance/meetings/[id]/items/order.put'
import agendaPost from '../../server/api/governance/meetings/[id]/agenda.post'
import apologiesPost from '../../server/api/governance/meetings/[id]/apologies.post'
import attendancePut from '../../server/api/governance/meetings/[id]/attendance.put'
import attendeesPost from '../../server/api/governance/meetings/[id]/attendees.post'
import heldPost from '../../server/api/governance/meetings/[id]/held.post'
import cancelPost from '../../server/api/governance/meetings/[id]/cancel.post'
import draftGet from '../../server/api/governance/meetings/[id]/minutes-draft.get'
import calendarGet from '../../server/api/governance/meetings/[id]/calendar.ics.get'
import versionsPost from '../../server/api/governance/documents/[id]/versions.post'
import signOffPost from '../../server/api/governance/documents/[id]/sign-off.post'
import busy from '../../server/contributions/core.person-busy/governance'
import feed from '../../server/contributions/core.calendar-feed/meetings'
import minutesHealth from '../../server/contributions/core.health-check/minutes-unwritten'
import { calendarKey } from '../../server/meetings/calendar'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'PATCH /api/governance/bodies/:id': bodyPatch,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'GET /api/governance/meetings': meetingsGet,
  'POST /api/governance/meetings': meetingsPost,
  'GET /api/governance/meetings/:id': meetingGet,
  'PATCH /api/governance/meetings/:id': meetingPatch,
  'GET /api/governance/meetings/options': optionsGet,
  'GET /api/governance/meetings/mine': myMeetingsGet,
  'POST /api/governance/meetings/:id/items': itemsPost,
  'PATCH /api/governance/meetings/:id/items/:itemId': itemPatch,
  'DELETE /api/governance/meetings/:id/items/:itemId': itemDelete,
  'PUT /api/governance/meetings/:id/items/order': orderPut,
  'POST /api/governance/meetings/:id/agenda': agendaPost,
  'POST /api/governance/meetings/:id/apologies': apologiesPost,
  'PUT /api/governance/meetings/:id/attendance': attendancePut,
  'POST /api/governance/meetings/:id/attendees': attendeesPost,
  'POST /api/governance/meetings/:id/held': heldPost,
  'POST /api/governance/meetings/:id/cancel': cancelPost,
  'GET /api/governance/meetings/:id/minutes-draft': draftGet,
  'GET /api/governance/meetings/:id/calendar.ics': calendarGet,
  'POST /api/governance/documents/:id/versions': versionsPost,
  'POST /api/governance/documents/:id/sign-off': signOffPost,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage', 'governance.meeting.manage', 'governance.document.upload', 'governance.document.sign-off']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
const NOV_1 = Date.parse('2026-11-01T12:00:00Z')
const HOUR = 3_600_000
const DAY = 24 * HOUR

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
  const text = await r.text()
  return { status: r.status, body: (r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text) as T }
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
const events = (name: string, id: string) => rows('SELECT 1 FROM core_events WHERE name = ? AND record_id = ?', name, id)
const meetingRow = (id: string) => rows<{ state: string, quorumMet: number | null, minutes: string | null, late: string | null }>(
  'SELECT state, quorum_met AS quorumMet, minutes_document_id AS minutes, late_notice_reason AS late FROM governance_meetings WHERE id = ?', id).then(r => r[0]!)

let n = 0
interface Committee { bodyId: string, postId: string, holders: Actor[], later: Actor }
/** A body with a post of two seats held today by two people, and a third whose term starts next year. */
async function committee(): Promise<Committee> {
  setClock(AUG_1)
  const bodyId = (await ok(req('POST', '/api/governance/bodies', { name: `Meeting committee ${++n}` }))).id
  const postId = (await ok(req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `member-${n}`, name: `Member ${n}`, seats: 3, termRule: 'year_end' }))).id
  // Tests map no facts to abilities, so the view that member-of brings is granted here.
  const holders = [await someone(['governance.meeting.view'], `Ada ${n}`), await someone(['governance.meeting.view'], `Ben ${n}`)]
  for (const h of holders) await ok(req('POST', `/api/governance/posts/${postId}/terms`, { accountId: h.accountId, capacity: 'elected', startsOn: '2026-08-01' }))
  const later = await someone(['governance.meeting.view'], `Cal ${n}`)
  await ok(req('POST', `/api/governance/posts/${postId}/terms`, { accountId: later.accountId, capacity: 'elected', startsOn: '2027-08-01' }))
  setClock(NOV_1)
  return { bodyId, postId, holders, later }
}
async function meeting(c: Committee, startsAt = NOV_1 + 14 * DAY): Promise<string> {
  return (await ok(req('POST', '/api/governance/meetings', { bodyId: c.bodyId, kind: 'ordinary', title: 'November committee', startsAt, endsAt: startsAt + 2 * HOUR, place: 'Green room' }))).id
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

describe('drafts and the agenda (GV-23.1 to 23.3, M1 to M3)', () => {
  it('starts a draft with the three standard items, seen only by managers', async () => {
    const c = await committee()
    const id = await meeting(c)
    const detail = await ok(req('GET', `/api/governance/meetings/${id}`))
    expect(detail.meeting.state).toBe('draft')
    expect(detail.items.map((i: { standard: string }) => i.standard)).toEqual(['apologies', 'last_minutes', 'matters_arising'])
    expect((await req('GET', `/api/governance/meetings/${id}`, undefined, c.holders[0])).status).toBe(404)
    expect((await ok(req('GET', '/api/governance/meetings', undefined, c.holders[0]))).meetings.map((m: { id: string }) => m.id)).not.toContain(id)
    expect((await req('POST', '/api/governance/meetings', { bodyId: c.bodyId, kind: 'ordinary', title: 'Not mine', startsAt: NOV_1 + DAY, endsAt: NOV_1 + DAY + HOUR }, c.holders[0])).status).toBe(403)
    expect((await req('POST', '/api/governance/meetings', { bodyId: c.bodyId, kind: 'ordinary', title: 'Backwards', startsAt: NOV_1 + DAY, endsAt: NOV_1 + DAY - HOUR })).status).toBe(422)
  })

  it('asks for a reason inside the notice, then sends to today\'s holders only, once each', async () => {
    const c = await committee()
    const id = await meeting(c, NOV_1 + 3 * DAY)
    const refused = await req('POST', `/api/governance/meetings/${id}/agenda`, {})
    expect(refused.status).toBe(422)
    expect(refused.body.fields).toHaveProperty('lateReason')
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, { lateReason: 'The venue moved the date' }))
    expect((await req('POST', `/api/governance/meetings/${id}/agenda`, { lateReason: 'Again' })).status).toBe(409)
    expect(await meetingRow(id)).toMatchObject({ state: 'agenda_sent', late: 'The venue moved the date' })
    const people = await rows<{ account: string, expected: number }>('SELECT account_id AS account, expected FROM governance_meeting_attendance WHERE meeting_id = ? ORDER BY account_id', id)
    expect(people.map(p => p.account).sort()).toEqual(c.holders.map(h => h.accountId).sort())
    for (const h of c.holders) expect(await notices('governance.agenda-sent', h.accountId!)).toHaveLength(1)
    expect(await notices('governance.agenda-sent', c.later.accountId!)).toHaveLength(0)
    expect(await events('governance.meeting.agenda-sent', id)).toHaveLength(1)
    const seen = await ok(req('GET', `/api/governance/meetings/${id}`, undefined, c.holders[0]))
    expect(seen.access).toEqual({ manage: false, member: true, mine: 'expected' })
    expect(seen.notice).toBeNull()
  })

  it('says what the screens need: lateness before sending, started and past, and the form\'s choices', async () => {
    const c = await committee()
    const soon = await meeting(c, NOV_1 + 3 * DAY)
    const fine = await meeting(c)
    expect((await ok(req('GET', `/api/governance/meetings/${soon}`))).notice).toEqual({ late: true, days: 7 })
    expect((await ok(req('GET', `/api/governance/meetings/${fine}`))).notice).toEqual({ late: false, days: 7 })
    expect((await ok(req('GET', `/api/governance/meetings/${fine}`))).meeting).toMatchObject({ started: false, past: false })
    setClock(NOV_1 + 14 * DAY + HOUR)
    expect((await ok(req('GET', `/api/governance/meetings/${fine}`))).meeting).toMatchObject({ started: true, past: false })
    setClock(NOV_1 + 15 * DAY)
    expect((await ok(req('GET', `/api/governance/meetings/${fine}`))).meeting).toMatchObject({ started: true, past: true })
    const choices = await ok(req('GET', `/api/governance/meetings/options?bodyId=${c.bodyId}`))
    expect(choices.posts.map((p: { id: string }) => p.id)).toEqual([c.postId])
    expect(Array.isArray(choices.spaces)).toBe(true)
    expect((await req('GET', `/api/governance/meetings/options?bodyId=${c.bodyId}`, undefined, c.holders[0])).status).toBe(403)
  })

  it('lists Your meetings for those sent the agenda, with their own status, and counts the coming ones', async () => {
    const c = await committee()
    const id = await meeting(c)
    const holder = c.holders[0]!
    expect((await ok(req('GET', '/api/governance/meetings/mine', undefined, holder))).meetings).toEqual([])
    expect(await inContext(() => myMeetingsCount.value(holder as never))).toBe(0)
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    await ok(req('POST', `/api/governance/meetings/${id}/apologies`, { apologies: true }, holder))
    const [mine] = (await ok(req('GET', '/api/governance/meetings/mine', undefined, holder))).meetings
    expect(mine).toMatchObject({ id, mine: 'apologies', where: 'Green room', past: false })
    expect(mine.calendar).toContain(`/api/governance/meetings/${id}/calendar.ics?k=`)
    expect(await inContext(() => myMeetingsCount.value(holder as never))).toBe(1)
    expect(await inContext(() => homeCount.value(holder as never))).toBe(1)
    expect((await ok(req('GET', '/api/governance/meetings/mine', undefined, c.later))).meetings).toEqual([])
  })

  it('tells those sent the agenda when it moves or an item changes, never naming a reserved one', async () => {
    const c = await committee()
    const id = await meeting(c)
    const draftItem = (await ok(req('POST', `/api/governance/meetings/${id}/items`, { title: 'Budget' }))).id
    await ok(req('PATCH', `/api/governance/meetings/${id}`, { startsAt: NOV_1 + 15 * DAY, endsAt: NOV_1 + 15 * DAY + HOUR }))
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    const holder = c.holders[0]!.accountId!
    expect(await notices('governance.meeting-changed', holder)).toHaveLength(0)

    await ok(req('PATCH', `/api/governance/meetings/${id}`, { title: 'November committee, renamed' }))
    expect(await notices('governance.meeting-changed', holder)).toHaveLength(0)
    await ok(req('PATCH', `/api/governance/meetings/${id}`, { startsAt: NOV_1 + 16 * DAY, endsAt: NOV_1 + 16 * DAY + HOUR }))
    expect(await notices('governance.meeting-changed', holder)).toHaveLength(1)
    await ok(req('POST', `/api/governance/meetings/${id}/items`, { title: 'A disciplinary matter', reserved: true }))
    await ok(req('PATCH', `/api/governance/meetings/${id}/items/${draftItem}`, { notes: 'Papers attached' }))
    const sent = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ? ORDER BY created_at', 'governance.meeting-changed', holder)
    expect(sent).toHaveLength(3)
    expect(sent.map(s => s.payload).join(' ')).toContain('a members-only item')
    expect(sent.map(s => s.payload).join(' ')).not.toContain('disciplinary')
  })

  it('shows reserved items to members of the body and not to other readers (M8)', async () => {
    const c = await committee()
    const id = await meeting(c)
    await ok(req('POST', `/api/governance/meetings/${id}/items`, { title: 'Reserved business', reserved: true }))
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    const outsider = await someone(['governance.meeting.view'], 'Olive Outsider')
    const titles = async (actor: Actor) => (await ok(req('GET', `/api/governance/meetings/${id}`, undefined, actor))).items.map((i: { title: string }) => i.title)
    expect(await titles(c.holders[0]!)).toContain('Reserved business')
    expect(await titles(outsider)).not.toContain('Reserved business')
  })

  it('reorders the agenda as a whole list and refuses a stale one', async () => {
    const c = await committee()
    const id = await meeting(c)
    const ids = (await ok(req('GET', `/api/governance/meetings/${id}`))).items.map((i: { id: string }) => i.id)
    await ok(req('PUT', `/api/governance/meetings/${id}/items/order`, { ids: [...ids].reverse() }))
    expect((await ok(req('GET', `/api/governance/meetings/${id}`))).items.map((i: { id: string }) => i.id)).toEqual([...ids].reverse())
    expect((await req('PUT', `/api/governance/meetings/${id}/items/order`, { ids: ids.slice(1) })).status).toBe(409)
    await ok(req('DELETE', `/api/governance/meetings/${id}/items/${ids[0]}`, {}))
    expect((await ok(req('GET', `/api/governance/meetings/${id}`))).items).toHaveLength(2)
  })
})

describe('apologies, attendance and quorum (GV-23.4, 23.5, M4, M5)', () => {
  it('takes apologies from the expected until the start, then attendance from managers', async () => {
    const c = await committee()
    const id = await meeting(c)
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    const [ada, ben] = c.holders as [Actor, Actor]
    await ok(req('POST', `/api/governance/meetings/${id}/apologies`, { apologies: true }, ada))
    expect((await req('POST', `/api/governance/meetings/${id}/apologies`, { apologies: true }, c.later)).status).toBe(409)
    expect((await req('PUT', `/api/governance/meetings/${id}/attendance`, { accountId: ben.accountId, status: 'present' })).status).toBe(409)
    expect((await req('POST', `/api/governance/meetings/${id}/held`, {})).status).toBe(409)

    setClock(NOV_1 + 14 * DAY + HOUR)
    expect((await req('POST', `/api/governance/meetings/${id}/apologies`, { apologies: false }, ada)).status).toBe(409)
    await ok(req('PUT', `/api/governance/meetings/${id}/attendance`, { accountId: ben.accountId, status: 'present' }))
    await ok(req('POST', `/api/governance/meetings/${id}/attendees`, { accountId: c.later.accountId }))
    const list = (await ok(req('GET', `/api/governance/meetings/${id}`))).attendance
    expect(list.map((a: { status: string }) => a.status).sort()).toEqual(['apologies', 'expected', 'present'])
    expect(list.find((a: { accountId: string }) => a.accountId === c.later.accountId)).toMatchObject({ expected: false })
  })

  it('marks an inquorate meeting held, never refusing, and opens its minutes for the minutes post', async () => {
    const c = await committee()
    await ok(req('PATCH', `/api/governance/bodies/${c.bodyId}`, { quorum: 2, minutesPostId: c.postId }))
    expect((await req('PATCH', `/api/governance/bodies/${c.bodyId}`, { quorum: 4 })).status).toBe(422)
    const id = await meeting(c)
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    setClock(NOV_1 + 14 * DAY + HOUR)
    await ok(req('PUT', `/api/governance/meetings/${id}/attendance`, { accountId: c.holders[0]!.accountId, status: 'present' }))
    const { minutesDocumentId } = await ok(req('POST', `/api/governance/meetings/${id}/held`, {}))
    expect(await meetingRow(id)).toMatchObject({ state: 'held', quorumMet: 0, minutes: minutesDocumentId })
    const [doc] = await rows<{ kind: string, recordType: string, recordId: string, ownerPostId: string }>(
      'SELECT kind, record_type AS recordType, record_id AS recordId, owner_post_id AS ownerPostId FROM governance_documents WHERE id = ?', minutesDocumentId)
    expect(doc).toEqual({ kind: 'governance.minutes', recordType: 'governance.meeting', recordId: id, ownerPostId: c.postId })
    expect(await events('governance.meeting.held', id)).toHaveLength(1)
    const { markdown } = await ok(req('GET', `/api/governance/meetings/${id}/minutes-draft`))
    expect(markdown).toContain('Inquorate: 1 of 2 needed.')
    expect(markdown).toContain(`**Present:** Ada ${n}`)
    expect(markdown).toContain('## 1. Apologies')
    expect((await req('POST', `/api/governance/meetings/${id}/cancel`, { reason: 'Too late' })).status).toBe(409)
  })
})

describe('minutes (GV-23.6, 23.7, M6)', () => {
  it('shows unwritten minutes on health after the due time, and moves to approved on sign-off', async () => {
    const c = await committee()
    const id = await meeting(c)
    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    setClock(NOV_1 + 14 * DAY + HOUR)
    const { minutesDocumentId } = await ok(req('POST', `/api/governance/meetings/${id}/held`, {}))
    setClock(NOV_1 + 30 * DAY)
    const unwritten = async () => {
      const r = await inContext(() => minutesHealth.check())
      return r.state === 'ok' ? 0 : r.sentence.startsWith('One') ? 1 : Number.parseInt(r.sentence)
    }
    const before = await unwritten()
    expect(before).toBeGreaterThan(0)

    const fileId = newId('fil')
    await env.DB.prepare(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, created_at)
      VALUES (?, ?, 'governance.document', ?, 'governance.document-version', 0, 'internal', 'application/pdf', 10, 'x', 'record', 'ready', ?)`).bind(fileId, `k-${fileId}`, minutesDocumentId, AUG_1).run()
    expect((await ok(req('GET', `/api/governance/meetings/${id}`))).minutes).toEqual({ latest: null, waiting: false, maySignOff: false })
    await ok(req('POST', `/api/governance/documents/${minutesDocumentId}/versions`, { fileId }))
    expect(await unwritten()).toBe(before - 1)
    expect((await ok(req('GET', `/api/governance/meetings/${id}`))).minutes).toEqual({ latest: 1, waiting: true, maySignOff: true })
    expect((await ok(req('GET', `/api/governance/meetings/${id}`, undefined, c.holders[0]))).minutes).toMatchObject({ waiting: true, maySignOff: false })
    await ok(req('POST', `/api/governance/documents/${minutesDocumentId}/sign-off`, { kind: 'approved', number: 1 }))
    expect((await meetingRow(id)).state).toBe('minutes_approved')
    expect((await ok(req('GET', `/api/governance/meetings/${id}`))).minutes).toMatchObject({ latest: 1, waiting: false })
    expect(await events('governance.minutes.approved', id)).toHaveLength(1)
    expect((await req('PUT', `/api/governance/meetings/${id}/attendance`, { accountId: c.holders[0]!.accountId, status: 'absent' })).status).toBe(409)
  })
})

describe('cancelling and calendars (GV-23.8, M7, C-66, C-70)', () => {
  it('holds the expected busy until cancelled, tells them, and keeps the feed and file in step', async () => {
    const c = await committee()
    const id = await meeting(c)
    const ada = c.holders[0]!.accountId!
    const window = { accountIds: [ada], from: NOV_1, to: NOV_1 + 30 * DAY }
    expect(await inContext(() => busy.busy(window))).toHaveLength(0)
    expect(await inContext(() => feed.events(ada, window.from, window.to))).toHaveLength(0)

    await ok(req('POST', `/api/governance/meetings/${id}/agenda`, {}))
    expect(await inContext(() => busy.busy(window))).toEqual([expect.objectContaining({ accountId: ada, kind: 'meeting', firm: true, record: { type: 'governance.meeting', id } })])
    const [event] = await inContext(() => feed.events(ada, window.from, window.to))
    expect(event).toMatchObject({ key: id, status: 'confirmed', location: 'Green room', title: expect.stringContaining('ordinary meeting') })
    expect(event!.title).not.toContain('November')
    const key = await inContext(() => calendarKey(id))
    expect((await req('GET', `/api/governance/meetings/${id}/calendar.ics?k=wrong`)).status).toBe(404)
    expect((await req('GET', `/api/governance/meetings/${id}/calendar.ics?k=${encodeURIComponent(key)}`)).body).toContain('BEGIN:VEVENT')

    expect((await req('POST', `/api/governance/meetings/${id}/cancel`, {})).status).toBe(422)
    await ok(req('POST', `/api/governance/meetings/${id}/cancel`, { reason: 'The theatre is closed that week' }))
    expect(await inContext(() => busy.busy(window))).toHaveLength(0)
    expect((await inContext(() => feed.events(ada, window.from, window.to)))[0]).toMatchObject({ status: 'cancelled' })
    expect(await notices('governance.meeting-cancelled', ada)).toHaveLength(1)
    expect(await events('governance.meeting.cancelled', id)).toHaveLength(1)
    expect((await req('PATCH', `/api/governance/meetings/${id}`, { title: 'Back on' })).status).toBe(409)
  })
})
