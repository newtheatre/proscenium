// Training in Availability (part 5; AV-17, T-AV-22): a course's waiting list is a group to find a time
// for, and a time found for it becomes an unpublished session of that course, for its session managers.
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { setAccessProvider, useDb, type Actor } from '#kit'
import { call, inContext, keptOff, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import targetsGet from '../../../availability/server/api/availability/targets/index.get'
import openPost from '../../../availability/server/api/availability/targets/[id]/open.post'
import waitingGroup from '../../server/contributions/availability.group/course-waiting'
import { DAY, liveCourse, MANAGER, NOV_24, ready, req, someone } from './stage'

const app = server({ 'GET /api/availability/targets': targetsGet, 'POST /api/availability/targets/:id/open': openPost })
const PLAN = ['availability.find.use']
const START = NOV_24 + 3 * DAY
const HOUR = 3_600_000
const grants = new Map<string, string[]>()
async function planner(abilities: string[], name: string): Promise<Actor> {
  const who = await someone([...PLAN, ...abilities], name)
  grants.set(who.accountId!, who.grants as string[])
  return who
}
async function avail<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const r = await call(app, method, path, { actor, body, headers: { 'idempotency-key': `idem-${Math.random()}` } })
  return { status: r.status, body: await r.json() as T }
}

/** A live course with one full published session, one learner booked and two waiting. */
async function waitingFor(manager: Actor): Promise<{ courseId: string, title: string, group: string, booked: Actor, waiting: Actor[] }> {
  const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
  const { title } = (await rows<{ title: string }>('SELECT title FROM training_courses WHERE id = ?', courseId))[0]!
  const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: START, endsAt: START + 2 * HOUR, capacity: 1 })
  expect((await req(manager, 'POST', `/api/training/sessions/${made.body.sessionId}/publish`, {})).status).toBe(200)
  const [booked, ...waiting] = [await someone(['training.place.book'], 'Ann'), await someone(['training.place.book'], 'Bob'), await someone(['training.place.book'], 'Cat')]
  for (const who of [booked!, ...waiting]) await req(who, 'POST', `/api/training/sessions/${made.body.sessionId}/places`, {})
  return { courseId, title, group: `training.course-waiting:${courseId}`, booked: booked!, waiting }
}

beforeEach(async () => {
  await ready()
  await setModule('availability', true)
  // Groups ask by account, as in production, so each planner's grants follow the account.
  setAccessProvider({ ...testAccess, grants: async actor => (grants.get(actor.accountId ?? '') ?? actor.grants ?? []) as never })
})
afterAll(async () => {
  setAccessProvider(testAccess)
  await setModule('availability', false)
})

describe('a course\'s waiting list as a group', () => {
  it('is everyone waiting for an upcoming session of the course, planned for by its session managers', async () => {
    const manager = await planner(MANAGER, 'Max')
    const c = await waitingFor(manager)
    const members = await inContext(async () => (await useDb().all<{ id: string }>(sql`${await waitingGroup.members(c.group)}`)).map(r => r.id).sort())
    expect(members).toEqual(c.waiting.map(w => w.accountId).sort())
    expect(await inContext(() => waitingGroup.list(manager.accountId!))).toContainEqual({ id: c.group, label: c.title, hint: 'Waiting list' })
    expect(await inContext(() => waitingGroup.canPlan(manager.accountId!, c.group))).toBe(true)
    expect(await inContext(() => waitingGroup.canPlan(c.booked.accountId!, c.group))).toBe(false)
    expect(await inContext(() => waitingGroup.groupsOf(c.waiting[0]!.accountId!))).toEqual([{ id: c.group, label: `${c.title}: waiting list`, plannedBy: 'Training staff' }])
  })
})

describe('a training session from a found time (T-AV-22)', () => {
  it.skipIf(keptOff('availability'))('is offered for one course\'s waiting list to its session managers only', async () => {
    const manager = await planner(MANAGER, 'Max')
    const other = await planner(['training.course.view'], 'Olly')
    const c = await waitingFor(manager)
    const offered = async (actor: Actor, groups: string[]) => (await avail(actor, 'GET', `/api/availability/targets?${groups.map(g => `groupIds=${g}`).join('&')}`)).body.targets
    expect(await offered(manager, [c.group])).toContainEqual({ id: 'training.session', label: 'Training session' })
    expect(await offered(other, [c.group])).not.toContainEqual(expect.objectContaining({ id: 'training.session' }))
    expect(await offered(manager, [c.group, 'productions.team:pr_none'])).not.toContainEqual(expect.objectContaining({ id: 'training.session' }))
  })

  it.skipIf(keptOff('availability'))('opens an unpublished session of the course at that time, holding no places', async () => {
    const manager = await planner(MANAGER, 'Max')
    const c = await waitingFor(manager)
    const opened = await avail(manager, 'POST', '/api/availability/targets/training.session/open', { date: '2026-12-02', start: 1080, end: 1200, title: 'Extra session', groupIds: [c.group], accountIds: [] })
    expect(opened.status, JSON.stringify(opened.body)).toBe(200)
    const [made] = await rows<{ id: string, status: string, title: string, starts_at: number, ends_at: number, places_taken: number }>(
      'SELECT id, status, title, starts_at, ends_at, places_taken FROM training_sessions WHERE course_id = ? AND status = \'unpublished\'', c.courseId)
    expect(made).toMatchObject({ title: 'Extra session', starts_at: Date.parse('2026-12-02T18:00:00Z'), ends_at: Date.parse('2026-12-02T20:00:00Z'), places_taken: 0 })
    expect(await rows('SELECT 1 FROM training_session_places WHERE session_id = ?', made!.id)).toEqual([])
    expect(opened.body.link).toBe(`/console/training/sessions/${made!.id}`)
  })
})
