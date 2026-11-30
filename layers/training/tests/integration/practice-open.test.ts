// The fact training.practice-open (TR-58, T-PM-26): practice is reached only through a course.
import { beforeEach, describe, expect, it } from 'vitest'
import { fact, type Actor } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { MANAGER, ready, req, someone } from './stage'

beforeEach(ready)

// Tests share one database, so each takes a scenario of its own.
let SCENARIO = ''
beforeEach(() => { SCENARIO = `box-office.desk-${Math.random().toString(36).slice(2, 8)}` })
const open = (actor: Actor, scenario = SCENARIO) => inContext(() => fact('training.practice-open', actor, { type: 'core.practice-scenario', id: scenario }))

/** A live course whose one lesson has a practice section naming the scenario, with the lesson step's id. */
async function practiceCourse(manager: Actor): Promise<{ courseId: string, stepId: string }> {
  const made = await req(manager, 'POST', '/api/training/courses', { title: `Desk ${Math.random().toString(36).slice(2, 8)}`, expires: true, validFor: 365 * 86_400 })
  const saved = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps: [{ kind: 'lesson', title: 'Selling tickets' }] })
  await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps/${saved.body.stepIds[0]}/sections`, {
    sections: [{ kind: 'content', title: 'The desk', body: 'How a sale goes.' }, { kind: 'practice', title: 'Try it', scenarioId: SCENARIO }],
  })
  expect((await req(manager, 'POST', `/api/training/courses/${made.body.courseId}/publish`, {})).status).toBe(200)
  return { courseId: made.body.courseId, stepId: saved.body.stepIds[0] }
}

/** Publishes a version of the course whose lesson no longer names the scenario. */
async function dropScenario(manager: Actor, courseId: string): Promise<void> {
  expect((await req(manager, 'POST', `/api/training/courses/${courseId}/versions`)).status).toBe(200)
  const [step] = (await req(manager, 'GET', `/api/training/courses/${courseId}`)).body.preparing.steps
  await req(manager, 'PUT', `/api/training/courses/${courseId}/steps/${step.id}/sections`, { sections: [{ kind: 'content', title: 'The desk', body: 'How a sale goes.' }] })
  expect((await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, { changeKind: 'records-stand' })).status).toBe(200)
}

describe('training.practice-open (TR-58)', () => {
  it('opens a scenario to whoever may view a live course whose lesson names it, and nothing else', async () => {
    const manager = await someone(MANAGER)
    await practiceCourse(manager)
    const learner = await someone(['training.course.view'], 'Lee Learner')
    const outsider = await someone([], 'Owen Outside')
    expect(await open(learner)).toBe(true)
    expect(await open(learner, 'bar.pour-a-pint')).toBe(false)
    expect(await open(outsider)).toBe(false)
  })

  it('opens nothing through a course in preparation or retired', async () => {
    const manager = await someone(MANAGER)
    const made = await req(manager, 'POST', '/api/training/courses', { title: 'Not yet', expires: false })
    const saved = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps: [{ kind: 'lesson', title: 'Selling tickets' }] })
    await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps/${saved.body.stepIds[0]}/sections`, { sections: [{ kind: 'practice', title: 'Try it', scenarioId: SCENARIO }] })
    const learner = await someone(['training.course.view'], 'Lee Learner')
    expect(await open(learner)).toBe(false)

    const { courseId } = await practiceCourse(manager)
    expect(await open(learner)).toBe(true)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/retire`)).status).toBe(200)
    expect(await open(learner)).toBe(false)
  })

  it('keeps it open through a current record under a version that named it, and to the course\'s trainers', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await practiceCourse(manager)
    const holder = await someone([], 'Hana Holder')
    const trainer = await someone([], 'Tam Trainer')
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/awards`, { accountId: holder.accountId, reason: 'Trained before the system', expiresOn: '2027-06-01' })).status).toBe(200)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/trainers`, { accountId: trainer.accountId })).status).toBe(200)
    expect(await open(holder)).toBe(true)
    expect(await open(trainer)).toBe(true)

    await dropScenario(manager, courseId)
    const viewer = await someone(['training.course.view'], 'Vic Viewer')
    expect(await open(viewer)).toBe(false)
    expect(await open(trainer)).toBe(false)
    expect(await open(holder)).toBe(true)

    const [record] = await rows<{ id: string }>('SELECT id FROM training_records WHERE account_id = ?', holder.accountId)
    expect((await req(manager, 'POST', `/api/training/records/${record!.id}/revoke`, { code: 'left', note: 'Moved away' })).status).toBe(200)
    expect(await open(holder)).toBe(false)
  })
})
