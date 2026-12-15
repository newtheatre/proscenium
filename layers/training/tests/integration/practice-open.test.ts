// The fact training.practice-open (TR-58, T-PM-26): practice is reached only through a course, and the
// practice list names that course (PM-12).
import { beforeEach, describe, expect, it } from 'vitest'
import { fact, type Actor } from '#kit'
import { practiceList } from '../../../core/server/practice/service'
import opener from '../../server/contributions/core.practice-opener/training'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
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

/** A live course called `title` with steps of these kinds, whose last step (a lesson) has a practice section naming `scenario`. */
async function teaching(manager: Actor, title: string, scenario: string, kinds: string[]): Promise<string> {
  const at = kinds.length
  const steps = kinds.map((kind, i) => ({ kind, title: `Step ${i + 1}` }))
  const made = await req(manager, 'POST', '/api/training/courses', { title, expires: false })
  const saved = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps })
  await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps/${saved.body.stepIds[at - 1]}/sections`, { sections: [{ kind: 'practice', title: 'Try it', scenarioId: scenario }] })
  expect((await req(manager, 'POST', `/api/training/courses/${made.body.courseId}/publish`, {})).status).toBe(200)
  return made.body.courseId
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

describe('the course that opens a scenario (PM-12, PM-S1)', () => {
  const tag = () => Math.random().toString(36).slice(2, 8)

  it('names the course and lesson, the person\'s own course before any other they may view', async () => {
    const manager = await someone(MANAGER)
    const anyone = `A course ${tag()}`
    const theirs = `Z course ${tag()}`
    await teaching(manager, anyone, SCENARIO, ['lesson'])
    // A practical step before the lessons is not a lesson, so the practice is in lesson 2, not step 3.
    const own = await teaching(manager, theirs, SCENARIO, ['practical', 'lesson', 'lesson'])
    const viewer = await someone(['training.course.view'], 'Vic Viewer')
    const holder = await someone(['training.course.view'], 'Hana Holder')
    const outsider = await someone([], 'Owen Outside')
    expect((await req(manager, 'POST', `/api/training/courses/${own}/awards`, { accountId: holder.accountId, reason: 'Trained before the system', expiresOn: null })).status).toBe(200)

    const firstFor = async (actor: Actor) => (await inContext(() => opener.openedBy(actor))).find(o => o.scenarioId === SCENARIO)
    expect(await firstFor(viewer)).toEqual({ scenarioId: SCENARIO, course: anyone, lesson: 1 })
    expect(await firstFor(holder)).toEqual({ scenarioId: SCENARIO, course: theirs, lesson: 2 })
    expect(await firstFor(outsider)).toBeUndefined()
  })

  it('puts it on the scenario\'s card in the practice list', async () => {
    const manager = await someone(MANAGER)
    const title = `Box office volunteer ${tag()}`
    const courseId = await teaching(manager, title, 'box-office.desk-sale', ['lesson', 'lesson'])
    for (const id of ['finance', 'payments', 'box-office']) await setModule(id, true)
    // An administrator sees every card, so the one no course opens shows beside it.
    const holder = await someone(['core.practice.manage'], 'Hana Holder')
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/awards`, { accountId: holder.accountId, reason: 'Trained before the system', expiresOn: null })).status).toBe(200)

    const cards = new Map((await inContext(() => practiceList(holder))).scenarios.map(s => [s.id, s.openedBy]))
    expect(cards.get('box-office.desk-sale')).toEqual({ course: title, lesson: 2 })
    expect(cards.get('box-office.door-scan')).toBeNull()
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/retire`)).status).toBe(200)
  })
})
