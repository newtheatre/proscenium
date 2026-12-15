// Asking for a course with no session planned (M3), the count a trainer and a manager see (M7, K2),
// and the people who asked being told when the next session is published. Also a course's length.
import { beforeEach, describe, expect, it } from 'vitest'
import type { Actor } from '#kit'
import { rows } from '../../../../tests/integration/helpers'
import { DAY, MANAGER, NOV_24, liveCourse, ready, req, someone } from './stage'

beforeEach(ready)

const HOUR = 3_600_000
const learner = (name?: string) => someone(['training.course.view', 'training.place.book'], name)
const SESSION_STEP = [{ kind: 'session', title: 'Come along' }]

async function slugOf(manager: Actor, courseId: string): Promise<string> {
  return (await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.course.slug
}

async function trainerOf(courseId: string): Promise<Actor> {
  const trainer = await someone(['training.course.view'], 'Tess Trainer')
  await rows('INSERT INTO training_course_trainers (course_id, account_id, added_at) VALUES (?, ?, 0)', courseId, trainer.accountId)
  const at = { type: 'training.course', id: courseId }
  return { ...trainer, grants: [...trainer.grants!, { ability: 'training.sign-off.record', via: 'fact', record: at }, { ability: 'training.session.run', via: 'fact', record: at }] } as Actor
}

async function publishedSession(manager: Actor, courseId: string): Promise<string> {
  const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: NOV_24 + 7 * DAY, endsAt: NOV_24 + 7 * DAY + 2 * HOUR, capacity: 8 })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const published = await req(manager, 'POST', `/api/training/sessions/${made.body.sessionId}/publish`, {})
  expect(published.status, JSON.stringify(published.body)).toBe(200)
  return made.body.sessionId
}

describe('asking for a course (M3)', () => {
  it('records one open request a person, counted on the trainer\'s teaching page and on K2', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, SESSION_STEP)
    const slug = await slugOf(manager, courseId)
    const trainer = await trainerOf(courseId)
    const a = await learner('Ann Asker')
    const b = await learner('Bo Asker')

    expect((await req(a, 'GET', `/api/training/me/courses/${slug}`)).body.requestedAt).toBeNull()
    const asked = await req(a, 'POST', `/api/training/courses/${courseId}/requests`, {})
    expect(asked.status, JSON.stringify(asked.body)).toBe(200)
    // Asking twice keeps one request.
    expect((await req(a, 'POST', `/api/training/courses/${courseId}/requests`, {})).status).toBe(200)
    await req(b, 'POST', `/api/training/courses/${courseId}/requests`, {})
    expect(await rows('SELECT 1 FROM training_course_requests WHERE course_id = ?', courseId)).toHaveLength(2)
    expect((await req(a, 'GET', `/api/training/me/courses/${slug}`)).body.requestedAt).toBe(NOV_24)

    const teaching = (await req(trainer, 'GET', '/api/training/teaching')).body
    expect(teaching.requests).toEqual([{ courseId, title: expect.any(String), slug, count: 2 }])
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.overview.requests).toBe(2)
  })

  it('tells the people who asked when the next session is published, and answers their requests', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, SESSION_STEP)
    const slug = await slugOf(manager, courseId)
    const trainer = await trainerOf(courseId)
    const a = await learner('Ann Asker')
    await req(a, 'POST', `/api/training/courses/${courseId}/requests`, {})

    const sessionId = await publishedSession(manager, courseId)
    const told = await rows<{ account_id: string }>('SELECT account_id FROM core_notifications WHERE type_key = \'training.course-session-published\'')
    expect(told.map(r => r.account_id)).toEqual([a.accountId])
    expect(await rows('SELECT 1 FROM training_course_requests WHERE course_id = ? AND answered_at IS NOT NULL', courseId)).toHaveLength(1)
    expect((await req(a, 'GET', `/api/training/me/courses/${slug}`)).body.requestedAt).toBeNull()
    expect((await req(trainer, 'GET', '/api/training/teaching')).body.requests).toEqual([])

    // A second session tells nobody: the request was answered by the first.
    await publishedSession(manager, courseId)
    expect(await rows('SELECT 1 FROM core_notifications WHERE type_key = \'training.course-session-published\'')).toHaveLength(1)
    expect(sessionId).toBeTruthy()
  })

  it('counts and tells a person once after their two accounts are merged, each having asked (TR-W1)', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, SESSION_STEP)
    const trainer = await trainerOf(courseId)
    const old = await learner('Mo Merged')
    const kept = await learner('Mo Merged')
    await req(old, 'POST', `/api/training/courses/${courseId}/requests`, {})
    await req(kept, 'POST', `/api/training/courses/${courseId}/requests`, {})
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', kept.accountId, old.accountId)
    expect(await rows('SELECT 1 FROM training_course_requests WHERE course_id = ? AND answered_at IS NULL', courseId)).toHaveLength(2)

    expect((await req(trainer, 'GET', '/api/training/teaching')).body.requests).toEqual([expect.objectContaining({ courseId, count: 1 })])
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.overview.requests).toBe(1)

    await publishedSession(manager, courseId)
    const told = await rows<{ account_id: string }>('SELECT account_id FROM core_notifications WHERE type_key = \'training.course-session-published\' AND subject_id IN (SELECT id FROM training_sessions WHERE course_id = ?)', courseId)
    expect(told.map(r => r.account_id)).toEqual([kept.accountId])
    expect(await rows('SELECT 1 FROM training_course_requests WHERE course_id = ? AND answered_at IS NULL', courseId)).toEqual([])
  })

  it('refuses a request while a session is open to book, and for a course that is not live', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, SESSION_STEP)
    await publishedSession(manager, courseId)
    const a = await learner()
    const open = await req(a, 'POST', `/api/training/courses/${courseId}/requests`, {})
    expect(open.status).toBe(409)
    expect(open.body.code).toBe('training.course-request.session-open')

    const draft = await req(manager, 'POST', '/api/training/courses', { title: 'Not yet', expires: false })
    expect((await req(a, 'POST', `/api/training/courses/${draft.body.courseId}/requests`, {})).status).toBe(404)
  })
})

describe('how long a course takes (M2, M3)', () => {
  it('is set on the version in preparation, shown once published, and carried to the next version', async () => {
    const manager = await someone(MANAGER)
    const made = await req(manager, 'POST', '/api/training/courses', { title: 'Fire safety', expires: false })
    const courseId = made.body.courseId
    const saved = await req(manager, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }], durationMinutes: 20 })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.preparing.version.durationMinutes).toBe(20)
    await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})

    const person = await learner()
    const row = (await req(person, 'GET', '/api/training/catalogue')).body.courses.find((c: any) => c.id === courseId)
    expect(row.durationMinutes).toBe(20)
    const slug = await slugOf(manager, courseId)
    expect((await req(person, 'GET', `/api/training/me/courses/${slug}`)).body.course.durationMinutes).toBe(20)

    await req(manager, 'POST', `/api/training/courses/${courseId}/versions`, {})
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.preparing.version.durationMinutes).toBe(20)
    // Saving steps without the field leaves it; null clears it.
    await req(manager, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }] })
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.preparing.version.durationMinutes).toBe(20)
    await req(manager, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'Show you can do it' }], durationMinutes: null })
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.preparing.version.durationMinutes).toBeNull()
    expect((await req(manager, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'practical', title: 'x' }], durationMinutes: 0 })).status).toBe(422)
  })
})
