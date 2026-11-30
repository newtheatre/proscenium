// Training's figures for Reports (TR-51, REP-23): counts only, read through core's readMeasure.
import { beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, type Actor } from '#kit'
import { readMeasure } from '../../../core/server/measures/service'
import { inContext } from '../../../../tests/integration/helpers'
import { AUTHOR, quizCourse } from './quiz-stage'
import { DAY, MANAGER, NOV_24, liveCourse, ready, req, someone, today } from './stage'

beforeEach(ready)

const HOUR = 3_600_000
const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' }

async function read(id: string, query: { from?: string, to?: string, by?: string[] } = {}) {
  const answer = await inContext(() => readMeasure(id, { ...NOVEMBER, by: [], ...query } as never))
  if (answer.state !== 'ok') return answer.state
  return answer.rows
}

/** Rows of one course only, since tests share the database. */
const ofCourse = (rows: unknown, courseId: string) => (rows as { keys: Record<string, string>, value: number }[]).filter(r => r.keys['training.course'] === courseId)

async function competency(manager: Actor, courseId: string): Promise<string> {
  const made = await req(manager, 'POST', '/api/training/competencies', { title: `Desk ${Math.random().toString(36).slice(2, 8)}` })
  await req(manager, 'PUT', `/api/training/competencies/${made.body.competencyId}/routes`, { routes: [{ label: 'The course', items: [{ kind: 'course', courseId }] }] })
  expect((await req(manager, 'POST', `/api/training/competencies/${made.body.competencyId}/activate`, {})).status).toBe(200)
  return made.body.competencyId
}

describe('records (TR-51)', () => {
  it('counts completions by course and how they were earned, lapsing by course and month, and holders by competency', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await liveCourse(manager)
    const signed = await someone([], 'Sia Signed')
    const direct = await someone([], 'Dev Direct')
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/sign-offs`, { accountId: signed.accountId, stepId: stepIds[0], occurredOn: today })).status).toBe(200)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/awards`, { accountId: direct.accountId, reason: 'Trained before the system', expiresOn: '2026-12-15' })).status).toBe(200)
    const competencyId = await competency(manager, courseId)

    expect(ofCourse(await read('training.completions', { by: ['training.course', 'training.route-kind'] }), courseId).map(r => [r.keys['training.route-kind'], r.value]).sort())
      .toEqual([['direct', 1], ['in-person', 1]])
    expect(ofCourse(await read('training.completions', { from: '2026-10-01', to: '2026-10-31', by: ['training.course'] }), courseId)).toEqual([])
    expect(ofCourse(await read('training.lapsing', { from: '2026-11-01', to: '2027-01-31', by: ['training.course', 'month'] }), courseId))
      .toEqual([{ keys: { 'training.course': courseId, 'month': '2026-12' }, value: 1 }])

    const holders = await read('training.holders', { to: today, by: ['training.competency'] }) as { keys: Record<string, string>, value: number }[]
    expect(holders.find(r => r.keys['training.competency'] === competencyId)?.value).toBe(2)
    expect(await read('training.holders', { from: '2026-10-01', to: '2026-10-31' })).toBe('unsupported')
  })
})

describe('sessions and quizzes (TR-51)', () => {
  it('counts places by how they ended, in the month of the session', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager, [{ kind: 'session', title: 'Come along' }])
    const made = await req(manager, 'POST', `/api/training/courses/${courseId}/sessions`, { startsAt: NOV_24 + 2 * DAY, endsAt: NOV_24 + 2 * DAY + 2 * HOUR, capacity: 5 })
    const sessionId = made.body.sessionId
    expect((await req(manager, 'POST', `/api/training/sessions/${sessionId}/publish`, {})).status).toBe(200)
    const people = [await someone(['training.place.book', 'training.course.view'], 'Ann Came'), await someone(['training.place.book', 'training.course.view'], 'Bo Absent')]
    const places = await Promise.all(people.map(async p => (await req(p, 'POST', `/api/training/sessions/${sessionId}/places`, {})).body.placeId as string))
    advanceClock(2 * DAY + 3 * HOUR)
    const marked = await req(manager, 'PUT', `/api/training/sessions/${sessionId}/attendance`, { marks: [{ placeId: places[0], state: 'attended' }, { placeId: places[1], state: 'absent' }] })
    expect(marked.status, JSON.stringify(marked.body)).toBe(200)

    expect(ofCourse(await read('training.session-attendance', { by: ['training.course', 'training.place-outcome'] }), courseId).map(r => [r.keys['training.place-outcome'], r.value]).sort())
      .toEqual([['absent', 1], ['attended', 1]])
  })

  it('counts first attempts and first passes at each quiz, and the pass rate of first attempts', async () => {
    const author = await someone(AUTHOR, 'Tess Trainer')
    const { stepId, courseId } = await quizCourse(author)
    const learners = [await someone(['training.course.view'], 'Fay First'), await someone(['training.course.view'], 'Sid Second')]
    const quiz = (who: Actor, right: boolean) => req(who, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: right ? { exit: 'left', alone: false } : { exit: 'right', alone: true } })
    await quiz(learners[0]!, true)
    await quiz(learners[1]!, false)
    expect((await quiz(learners[1]!, true)).body.passed).toBe(true)

    const ofStep = (rows: unknown) => (rows as { keys: Record<string, string>, value: number }[]).filter(r => r.keys['training.quiz-step'] === stepId).map(r => r.value)
    expect(ofStep(await read('training.quiz-first-attempts', { by: ['training.quiz-step'] }))).toEqual([2])
    expect(ofStep(await read('training.quiz-first-passes', { by: ['training.quiz-step'] }))).toEqual([1])
    expect(ofStep(await read('training.quiz-pass-rate', { by: ['training.quiz-step'] }))).toEqual([50])
  })
})
