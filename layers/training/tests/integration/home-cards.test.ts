// The home cards' counts (training-records part 5, core.home-card): training lapsing in the next 30
// days on the console, and on the members' home a person's own training news and a trainer's people.
import { beforeEach, describe, expect, it } from 'vitest'
import { nowMs, type Actor } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import lapsingSoon from '../../server/contributions/core.count/lapsing-soon'
import membersHome from '../../server/contributions/core.count/members-home'
import recordsHeld from '../../server/contributions/core.count/records-held'
import teachingWaiting from '../../server/contributions/core.count/teaching-waiting'
import { DAY, MANAGER, liveCourse, ready, req, someone } from './stage'

beforeEach(ready)

const day = (offset: number) => new Date(nowMs() + offset * DAY).toISOString().slice(0, 10)

async function award(manager: Actor, courseId: string, person: Actor, expiresIn: number) {
  const given = await req(manager, 'POST', `/api/training/courses/${courseId}/awards`, { accountId: person.accountId, reason: 'Trained before the system', expiresOn: day(expiresIn) })
  expect(given.status, JSON.stringify(given.body)).toBe(200)
}

describe('the home cards\' counts', () => {
  it('counts training that lapses in the next 30 days for the console', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const before = await inContext(() => lapsingSoon.value(manager))
    await award(manager, courseId, await someone(), 20)
    await award(manager, courseId, await someone(), 300)
    expect(await inContext(() => lapsingSoon.value(manager))).toBe(before + 1)
  })

  it('counts a person\'s own training news, and nothing for someone with none', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const person = await someone(['training.course.view'])
    expect(await inContext(() => membersHome.value(person))).toBe(0)
    await award(manager, courseId, person, 10)
    expect(await inContext(() => membersHome.value(person))).toBe(1)
  })

  it('counts the training records a person has held, for My account\'s Training section (TR-07)', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    const person = await someone(['training.course.view'])
    expect(await inContext(() => recordsHeld.value(person))).toBe(0)
    await award(manager, courseId, person, 300)
    expect(await inContext(() => recordsHeld.value(person))).toBe(1)
    expect(await inContext(() => recordsHeld.value({ ...person, accountId: undefined } as Actor))).toBe(0)
  })

  it('counts the people part-way through a trainer\'s courses', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await liveCourse(manager, [{ kind: 'practical', title: 'Cash up', timesRequired: 2 }])
    const trainer = await someone(['training.course.view'], 'Tess Trainer')
    await rows('INSERT INTO training_course_trainers (course_id, account_id, added_at) VALUES (?, ?, 0)', courseId, trainer.accountId)
    // The test access provider maps no facts, so the course-trainer fact's abilities come as grants at the course.
    const signer = { ...trainer, grants: [...trainer.grants!, { ability: 'training.sign-off.record', via: 'fact', record: { type: 'training.course', id: courseId } }] } as Actor
    expect(await inContext(() => teachingWaiting.value(signer))).toBe(0)
    const learner = await someone(['training.course.view'])
    expect((await req(signer, 'POST', `/api/training/courses/${courseId}/sign-offs`, { accountId: learner.accountId, stepId: stepIds[0], occurredOn: day(0) })).status).toBe(200)
    expect(await inContext(() => teachingWaiting.value(signer))).toBe(1)
  })
})
