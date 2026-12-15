// Online lessons and quizzes (TR-39 to TR-45; O1 to O5, Q1 to Q6).
import { beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, type Actor } from '#kit'
import { rows } from '../../../../tests/integration/helpers'
import { DAY, MANAGER, ready, req, someone } from './stage'
import { AUTHOR, quizCourse, quizForm } from './quiz-stage'
import { req as formsReq } from '../../../forms/tests/integration/stage'

beforeEach(ready)

const learner = (name?: string) => someone(['training.course.view'], name)

/** A course whose steps are given, in preparation (version 1), with its step ids. */
async function draftCourse(manager: Actor, steps: unknown[]): Promise<{ courseId: string, stepIds: string[] }> {
  const made = await req(manager, 'POST', '/api/training/courses', { title: `Online ${Math.random().toString(36).slice(2, 8)}`, expires: true, validFor: 365 * 86_400 })
  const saved = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps })
  expect(saved.status, JSON.stringify(saved.body)).toBe(200)
  return { courseId: made.body.courseId, stepIds: saved.body.stepIds }
}

describe('online lessons (TR-39, TR-40; O1, O2, O5)', () => {
  it('opens sections in order, and reaching the last signs off and awards', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await draftCourse(manager, [{ kind: 'lesson', title: 'Fire safety online' }])
    const saved = await req(manager, 'PUT', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`, {
      sections: [
        { kind: 'content', title: 'Exits', body: 'Know your exits.' },
        { kind: 'content', title: 'Extinguishers', body: 'Which is which.', videoUrl: 'https://videos.example/fire', videoCaptionNote: 'Captions are in English.' },
        { kind: 'practice', title: 'Try it', scenarioId: 'fire-drill' },
      ],
    })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})).status).toBe(200)
    const [one, two, three] = saved.body.sectionIds

    const person = await learner()
    const lesson = await req(person, 'GET', `/api/training/courses/${courseId}/steps/${stepIds[0]}/lesson`)
    expect(lesson.body.sections.map((x: any) => x.open)).toEqual([true, false, false])
    expect((await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${two}/reached`, {})).body.code).toBe('training.section.not-open')
    expect((await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${one}/reached`, {})).body).toMatchObject({ done: false })
    // Reaching the same section again records nothing new.
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${one}/reached`, {})
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${two}/reached`, {})
    const last = await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${three}/reached`, {})
    expect(last.status, JSON.stringify(last.body)).toBe(200)
    expect(last.body.done).toBe(true)
    expect(last.body.recordId).toMatch(/^trec_/)
    expect(await rows('SELECT kind FROM training_sign_offs WHERE account_id = ?', person.accountId)).toEqual([{ kind: 'lesson' }])
  })

  it('freezes a published lesson, and copies its sections into the next version carrying from them', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await draftCourse(manager, [{ kind: 'lesson', title: 'Bar basics' }])
    await req(manager, 'PUT', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`, { sections: [{ kind: 'content', title: 'Pouring', body: 'Slowly.' }] })
    // Saving the steps again keeps the lesson's sections.
    await req(manager, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ id: stepIds[0], kind: 'lesson', title: 'Bar basics' }, { kind: 'reading', title: 'The licence' }] })
    expect(await rows('SELECT title FROM training_lesson_sections WHERE step_id = ?', stepIds[0])).toEqual([{ title: 'Pouring' }])
    const editing = await req(manager, 'GET', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`)
    expect(editing.status, JSON.stringify(editing.body)).toBe(200)
    expect(editing.body).toMatchObject({ step: { title: 'Bar basics' }, editable: true, sections: [{ title: 'Pouring', carried: false }] })
    expect((await req(await learner(), 'GET', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`)).status).toBe(403)
    await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`)).body.editable).toBe(false)
    const frozen = await req(manager, 'PUT', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`, { sections: [{ kind: 'content', title: 'Changed' }] })
    expect(frozen.body.code).toBe('training.version-published')

    await req(manager, 'POST', `/api/training/courses/${courseId}/versions`, {})
    const copied = await rows<any>(`SELECT x.title, x.carries_section_id FROM training_lesson_sections x JOIN training_course_steps s ON s.id = x.step_id
      JOIN training_course_versions v ON v.id = s.version_id WHERE v.course_id = ? AND v.number = 2`, courseId)
    const [original] = await rows<{ id: string }>('SELECT id FROM training_lesson_sections WHERE step_id = ?', stepIds[0])
    expect(copied).toEqual([{ title: 'Pouring', carries_section_id: original!.id }])
    const next = (await rows<{ id: string }>('SELECT s.id FROM training_course_steps s JOIN training_course_versions v ON v.id = s.version_id WHERE v.course_id = ? AND v.number = 2', courseId))[0]!.id
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}/steps/${next}/sections`)).body).toMatchObject({ editable: true, sections: [{ title: 'Pouring', carried: true }] })
  })
})

describe('quizzes (TR-42 to TR-45; Q1 to Q6)', () => {
  it('refuses to publish a quiz whose form has no pass mark (Q1)', async () => {
    const author = await someone(AUTHOR)
    const made = await req(author, 'POST', '/api/training/courses', { title: 'Unmarked', expires: false })
    const formId = await quizForm(author, made.body.courseId, false)
    await req(author, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps: [{ kind: 'quiz', title: 'Quiz', formId }] })
    const refused = await req(author, 'POST', `/api/training/courses/${made.body.courseId}/publish`, {})
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe('training.quiz.not-marked')
  })

  it('marks on the server, limits failed tries, takes an allowance, and a pass signs the step off once', async () => {
    const author = await someone(AUTHOR, 'Tess Trainer')
    const { courseId, stepId } = await quizCourse(author, {}, [{ kind: 'practical', title: 'Show it on the night' }])
    const person = await learner()
    const read = await req(person, 'GET', `/api/training/courses/${courseId}/steps/${stepId}/quiz`)
    expect(read.status, JSON.stringify(read.body)).toBe(200)
    expect(JSON.stringify(read.body.definition)).not.toMatch(/"answer"|passMark/)
    expect(read.body.state).toMatchObject({ tries: 2, used: 0, passed: false })
    expect(read.body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const notices = (type: string) => rows('SELECT 1 FROM core_notifications WHERE type_key = ? AND account_id = ?', type, person.accountId)
    const wrong = { exit: 'right', alone: true }
    const first = await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: wrong })
    expect(await notices('training.quiz-locked')).toEqual([])
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    // After a fail, show_answers after-pass shows the score only.
    expect(first.body).toMatchObject({ score: 0, outOf: 2, passed: false, questions: [], recordId: null })
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: wrong })
    const responses = (await rows('SELECT 1 FROM forms_responses WHERE subject_id = ?', courseId)).length
    const third = await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'left', alone: false } })
    expect(third.status).toBe(409)
    expect(third.body.code).toBe('training.quiz.limit')
    expect(await rows('SELECT 1 FROM forms_responses WHERE subject_id = ?', courseId)).toHaveLength(responses)
    // Told once, on the failure that used the last try, when the next opens (TR-44).
    expect(await notices('training.quiz-locked')).toHaveLength(1)

    expect((await req(author, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/allowances`, { accountId: author.accountId })).body.code).toBe('training.own-allowance')
    expect((await req(author, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/allowances`, { accountId: person.accountId, note: 'Talked it through' })).status).toBe(200)
    expect(await notices('training.quiz-allowance')).toHaveLength(1)
    const pass = await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'left', alone: false } })
    expect(pass.status, JSON.stringify(pass.body)).toBe(200)
    expect(pass.body).toMatchObject({ score: 2, outOf: 2, passed: true })
    expect(pass.body.questions).toEqual([{ questionId: 'exit', label: 'Question exit', correct: true, feedback: 'Yes' }, { questionId: 'alone', label: 'Question alone', correct: true }])
    expect(pass.body.recordId).toBeNull()
    expect(await rows('SELECT kind, attempt_id FROM training_sign_offs WHERE account_id = ?', person.accountId)).toEqual([{ kind: 'quiz', attempt_id: pass.body.attemptId }])
    expect((await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'left', alone: false } })).body.code).toBe('training.quiz.passed')
  })

  it('creates a quiz from Training\'s template that a course can pin as it stands (TR-42)', async () => {
    const author = await someone(AUTHOR)
    const offered = (await formsReq('GET', '/api/forms/templates', undefined, author as any)).body.templates as any[]
    expect(offered.find(x => x.key === 'training.quiz')).toMatchObject({ slots: ['training.quiz'], mode: 'submission' })

    const made = await req(author, 'POST', '/api/training/courses', { title: 'Front of house basics', expires: false })
    const courseId = made.body.courseId
    // What the step editor's "Create a quiz" does: start from the template, publish, attach.
    const { formId } = (await formsReq('POST', '/api/forms/forms', { title: 'Front of house basics quiz', template: 'training.quiz' }, author as any)).body
    const { body } = await formsReq('GET', `/api/forms/forms/${formId}`, undefined, author as any)
    expect((await formsReq('POST', `/api/forms/forms/${formId}/publish`, { editRevision: body.draft.editRevision }, author as any)).status).toBe(200)
    const attached = await formsReq('PUT', `/api/forms/slots/training.quiz/${courseId}/${formId}`, { audience: 'signed_in', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' }, author as any)
    expect(attached.status, JSON.stringify(attached.body)).toBe(200)
    expect((await req(author, 'PUT', `/api/training/courses/${courseId}/steps`, { steps: [{ kind: 'quiz', title: 'Basics quiz', formId }] })).status).toBe(200)
    const published = await req(author, 'POST', `/api/training/courses/${courseId}/publish`, {})
    expect(published.status, JSON.stringify(published.body)).toBe(200)
  })

  it('opens another try once retry_after has passed', async () => {
    const author = await someone(AUTHOR)
    const { courseId, stepId } = await quizCourse(author, { maxAttempts: 1 })
    const person = await learner()
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'right', alone: true } })
    expect((await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'right', alone: true } })).body.code).toBe('training.quiz.limit')
    advanceClock(DAY + 1000)
    const passed = await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: { exit: 'left', alone: false } })
    expect(passed.body).toMatchObject({ passed: true, recordId: expect.stringMatching(/^trec_/) })
  })
})

describe('cards on my training (screen M1)', () => {
  it('names a lesson part-way through with its sections reached, and a quiz shut until the next try', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await draftCourse(manager, [{ kind: 'lesson', title: 'Fire safety online' }])
    const saved = await req(manager, 'PUT', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections`, {
      sections: [1, 2, 3].map(n => ({ kind: 'content', title: `Part ${n}`, body: 'Read this.' })),
    })
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})).status).toBe(200)
    const person = await learner()
    expect((await req(person, 'GET', '/api/training/me')).body.inProgress).toEqual([])
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${saved.body.sectionIds[0]}/reached`, {})
    await req(person, 'POST', `/api/training/courses/${courseId}/steps/${stepIds[0]}/sections/${saved.body.sectionIds[1]}/reached`, {})
    let mine = (await req(person, 'GET', '/api/training/me')).body
    expect(mine.inProgress).toEqual([expect.objectContaining({ courseId, done: 0, of: 1, lesson: { stepId: stepIds[0], title: 'Fire safety online', reached: 2, sections: 3 }, quiz: null })])
    // A lesson begun counts as in progress on the catalogue too, though no step is signed off yet.
    const listed = (await req(person, 'GET', '/api/training/catalogue')).body.courses.find((c: { id: string }) => c.id === courseId)
    expect(listed).toMatchObject({ mine: { status: 'in-progress', done: 0, of: 1 }, needsSession: false, nextSession: null })

    const author = await someone(AUTHOR)
    const quiz = await quizCourse(author, { maxAttempts: 1 })
    await req(person, 'POST', `/api/training/courses/${quiz.courseId}/steps/${quiz.stepId}/quiz`, { answers: { exit: 'right', alone: true } })
    mine = (await req(person, 'GET', '/api/training/me')).body
    const shut = mine.inProgress.find((c: any) => c.courseId === quiz.courseId)
    expect(shut).toMatchObject({ lesson: null, quiz: { stepId: quiz.stepId, title: 'Fire quiz', from: expect.any(Number) } })
    advanceClock(DAY + 1000)
    mine = (await req(person, 'GET', '/api/training/me')).body
    expect(mine.inProgress.find((c: any) => c.courseId === quiz.courseId)?.quiz ?? null).toBeNull()
  })
})

describe('a course\'s quiz results (screen K2)', () => {
  it('counts tries and people, those who passed first time, and who has used their tries', async () => {
    const author = await someone(AUTHOR)
    const { courseId, stepId } = await quizCourse(author, { maxAttempts: 1 })
    const right = { exit: 'left', alone: false }
    const wrong = { exit: 'right', alone: true }
    const ace = await learner('Ada Ace')
    const later = await learner('Les Later')
    const stuck = await learner('Sid Stuck')
    await req(ace, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: right })
    await req(later, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: wrong })
    await req(author, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/allowances`, { accountId: later.accountId })
    await req(later, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: right })
    await req(stuck, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/quiz`, { answers: wrong })

    const seen = await req(author, 'GET', `/api/training/courses/${courseId}/results`)
    expect(seen.status, JSON.stringify(seen.body)).toBe(200)
    expect(seen.body.quizzes).toEqual([expect.objectContaining({ stepId, title: 'Fire quiz', attempts: 4, people: 3, firstPassed: 1 })])
    expect(seen.body.quizzes[0].lockedOut).toEqual([expect.objectContaining({ accountId: stuck.accountId, name: 'Sid Stuck', nextTryAt: expect.any(Number) })])
    expect((await req(ace, 'GET', `/api/training/courses/${courseId}/results`)).status).toBe(403)
  })
})
