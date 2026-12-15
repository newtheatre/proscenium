// Courses to take first: a manager orders them, a learner sees which they hold, and the register
// names who lacks them. Advice only: a place is still booked without them.
import { beforeEach, describe, expect, it } from 'vitest'
import { DAY, MANAGER, NOV_24, liveCourse, ready, req, someone } from './stage'

beforeEach(ready)

const START = NOV_24 + 3 * DAY

describe('courses to take first', () => {
  it('saves them in order, refuses itself or an unknown course, and clears them', async () => {
    const manager = await someone(MANAGER)
    const a = await liveCourse(manager)
    const b = await liveCourse(manager)
    const { courseId } = await liveCourse(manager)
    const path = `/api/training/courses/${courseId}/first`
    const saved = await req(manager, 'PUT', path, { courseIds: [b.courseId, a.courseId] })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const read = await req(manager, 'GET', path)
    expect(read.body.edit).toBe(true)
    expect(read.body.courses.map((c: { id: string }) => c.id)).toEqual([b.courseId, a.courseId])

    expect((await req(manager, 'PUT', path, { courseIds: [courseId] })).body.code).toBe('training.course.bad-first')
    expect((await req(manager, 'PUT', path, { courseIds: ['tcrs_nothing'] })).body.code).toBe('training.course.bad-first')
    expect((await req(manager, 'PUT', path, { courseIds: [a.courseId, a.courseId] })).status).toBe(422)
    expect((await req(manager, 'GET', path)).body.courses).toHaveLength(2)

    expect((await req(manager, 'PUT', path, { courseIds: [] })).status).toBe(200)
    expect((await req(manager, 'GET', path)).body.courses).toEqual([])
  })

  it('shows a learner which they hold, and hides a course still in draft', async () => {
    const manager = await someone(MANAGER)
    const held = await liveCourse(manager)
    const notHeld = await liveCourse(manager)
    const draft = (await req(manager, 'POST', '/api/training/courses', { title: 'A draft', expires: false })).body.courseId
    const { courseId } = await liveCourse(manager)
    await req(manager, 'PUT', `/api/training/courses/${courseId}/first`, { courseIds: [held.courseId, notHeld.courseId, draft] })
    const learner = await someone(['training.course.view'])
    const signed = await req(manager, 'POST', `/api/training/courses/${held.courseId}/sign-offs`, { accountId: learner.accountId, stepId: held.stepIds[0], occurredOn: '2026-11-24' })
    expect(signed.status, JSON.stringify(signed.body)).toBe(200)

    const slug = (await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.course.slug
    const seen = await req(learner, 'GET', `/api/training/me/courses/${slug}`)
    expect(seen.body.first.map((c: { id: string, held: boolean }) => [c.id, c.held])).toEqual([[held.courseId, true], [notHeld.courseId, false]])
    expect((await req(learner, 'GET', `/api/training/courses/${courseId}/first`)).body.courses).toHaveLength(2)
  })

  it('names on the register who lacks which, for those who run it only, and still books them', async () => {
    const manager = await someone(MANAGER)
    const before = await liveCourse(manager)
    const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
    await req(manager, 'PUT', `/api/training/courses/${courseId}/first`, { courseIds: [before.courseId] })
    const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: START, endsAt: START + DAY / 12, capacity: 4 })
    const sessionId = made.body.sessionId
    await req(manager, 'POST', `/api/training/sessions/${sessionId}/publish`, {})
    const learner = await someone(['training.place.book', 'training.course.view'], 'Lee Newcomer')
    const booked = await req(learner, 'POST', `/api/training/sessions/${sessionId}/places`, {})
    expect(booked.status, JSON.stringify(booked.body)).toBe(200)

    const register = await req(manager, 'GET', `/api/training/sessions/${sessionId}/first`)
    expect(register.body.missing).toEqual([expect.objectContaining({ name: 'Lee Newcomer', courseIds: [before.courseId] })])
    expect((await req(learner, 'GET', `/api/training/sessions/${sessionId}/first`)).status).toBe(403)
  })

  it('warns at booking of a course to take first that the person will not hold by the session', async () => {
    const manager = await someone(MANAGER)
    const lapsing = await liveCourse(manager, undefined, { validFor: 40 * 86_400 })
    const kept = await liveCourse(manager)
    const never = await liveCourse(manager)
    const bookedFirst = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
    const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
    await req(manager, 'PUT', `/api/training/courses/${courseId}/first`, { courseIds: [lapsing.courseId, kept.courseId, never.courseId, bookedFirst.courseId] })
    const session = async (course: string, startsAt: number) => {
      const made = await req(manager, 'POST', `/api/training/courses/${course}/sessions`, { startsAt, endsAt: startsAt + DAY / 12, capacity: 4 })
      await req(manager, 'POST', `/api/training/sessions/${made.body.sessionId}/publish`, {})
      return made.body.sessionId as string
    }
    const later = NOV_24 + 60 * DAY
    const earlier = await session(bookedFirst.courseId, later - DAY)
    const sessionId = await session(courseId, later)
    const learner = await someone(['training.place.book', 'training.course.view'])
    for (const c of [lapsing, kept])
      await req(manager, 'POST', `/api/training/courses/${c.courseId}/sign-offs`, { accountId: learner.accountId, stepId: c.stepIds[0], occurredOn: '2026-11-24' })
    expect((await req(learner, 'POST', `/api/training/sessions/${earlier}/places`, {})).status).toBe(200)

    const seen = await req(learner, 'GET', `/api/training/sessions/${sessionId}`)
    expect(seen.body.firstGaps.map((c: { id: string, lapses: boolean }) => [c.id, c.lapses])).toEqual([[lapsing.courseId, true], [never.courseId, false]])
    expect((await req(manager, 'GET', `/api/training/sessions/${earlier}`)).body.firstGaps).toEqual([])
  })
})
