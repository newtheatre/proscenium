// Training sessions in the personal calendar feed (C-70, interface part 5): a session the person has a
// place on or trains, titled by course only; a waiting place is tentative and free; cancelled shows so.
import { beforeEach, describe, expect, it } from 'vitest'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import createVenue from '../../../core/server/api/core/venues/index.post'
import feed from '../../server/contributions/core.calendar-feed/sessions'
import { DAY, liveCourse, MANAGER, NOV_24, ready, req, someone } from './stage'

beforeEach(ready)

const HOUR = 3_600_000
const START = NOV_24 + 3 * DAY
const venues = server({ 'POST /api/core/venues': createVenue })

async function venue(): Promise<{ spaceId: string, name: string }> {
  const name = `Studio ${Math.random().toString(36).slice(2, 8)}`
  const made = await call(venues, 'POST', '/api/core/venues', { actor: person(['core.venue.manage']), body: { name } })
  return { spaceId: (await made.json() as { spaceId: string }).spaceId, name }
}

const learner = (name: string) => someone(['training.place.book', 'training.course.view'], name)
const events = (accountId: string, from = NOV_24, to = NOV_24 + 30 * DAY) => inContext(() => feed.events(accountId, from, to))

describe('training sessions in the calendar feed (C-70)', () => {
  it('lists a session to everyone with a place and to its trainers, by course and space only', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
    const [course] = await rows<{ title: string }>('SELECT title FROM training_courses WHERE id = ?', courseId)
    const trainer = await someone([], 'Tess Trainer')
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/trainers`, { accountId: trainer.accountId })).status).toBe(200)
    const room = await venue()
    const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: START, endsAt: START + 2 * HOUR, capacity: 1, spaceId: room.spaceId, title: 'Ann and Bob only' })
    const sessionId = made.body.sessionId as string
    expect(await events(trainer.accountId!)).toEqual([])
    expect((await req(manager, 'POST', `/api/training/sessions/${sessionId}/publish`, {})).status).toBe(200)

    const [ann, bob, cat, stranger] = [await learner('Ann'), await learner('Bob'), await learner('Cat'), await learner('Dee')]
    expect((await req(ann, 'POST', `/api/training/sessions/${sessionId}/places`, {})).body.state).toBe('booked')
    expect((await req(bob, 'POST', `/api/training/sessions/${sessionId}/places`, {})).body.state).toBe('waiting')

    const base = { key: sessionId, startsAt: START, endsAt: START + 2 * HOUR, title: `Training: ${course!.title}`, location: room.name }
    expect(await events(ann.accountId!)).toEqual([expect.objectContaining({ ...base, status: 'confirmed', transparent: false })])
    expect(await events(bob.accountId!)).toEqual([expect.objectContaining({ ...base, status: 'tentative', transparent: true })])
    expect(await events(trainer.accountId!)).toEqual([expect.objectContaining({ ...base, status: 'confirmed', transparent: false })])
    expect(await events(stranger.accountId!)).toEqual([])
    expect(await events(cat.accountId!)).toEqual([])
    expect(await events(ann.accountId!, START + 2 * HOUR, START + 3 * HOUR)).toEqual([])
  })

  it('shows the session cancelled once the place or the session is cancelled', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come to a session' }])
    const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: START, endsAt: START + 2 * HOUR, capacity: 2 })
    const sessionId = made.body.sessionId as string
    await req(manager, 'POST', `/api/training/sessions/${sessionId}/publish`, {})
    const [ann, bob] = [await learner('Ann'), await learner('Bob')]
    const place = await req(ann, 'POST', `/api/training/sessions/${sessionId}/places`, {})
    await req(bob, 'POST', `/api/training/sessions/${sessionId}/places`, {})

    expect((await req(ann, 'POST', `/api/training/places/${place.body.placeId}/cancel`, {})).status).toBe(200)
    expect(await events(ann.accountId!)).toEqual([expect.objectContaining({ key: sessionId, status: 'cancelled', location: undefined })])
    expect((await req(manager, 'POST', `/api/training/sessions/${sessionId}/cancel`, { reason: 'The trainer is ill' })).status).toBe(200)
    expect(await events(bob.accountId!)).toEqual([expect.objectContaining({ key: sessionId, status: 'cancelled' })])
  })
})
