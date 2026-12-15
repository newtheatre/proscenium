// Notes for trainers on a course: a manager writes them, the course's trainers read them, and
// nobody else sees them, not even in the course itself.
import { beforeEach, describe, expect, it } from 'vitest'
import type { Actor } from '#kit'
import { rows } from '../../../../tests/integration/helpers'
import { MANAGER, liveCourse, ready, req, someone } from './stage'

beforeEach(ready)

async function trainerOf(courseId: string): Promise<Actor> {
  const trainer = await someone(['training.course.view'], 'Tess Trainer')
  await rows('INSERT INTO training_course_trainers (course_id, account_id, added_at) VALUES (?, ?, 0)', courseId, trainer.accountId)
  const at = { type: 'training.course', id: courseId }
  return { ...trainer, grants: [...trainer.grants!, { ability: 'training.sign-off.record', via: 'fact', record: at }, { ability: 'training.session.run', via: 'fact', record: at }] } as Actor
}

describe('notes for trainers', () => {
  it('lets a manager write them and a trainer read them, without the right to edit', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}/notes`)).body).toEqual({ notes: null, edit: true })

    const saved = await req(manager, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: '## Before the session\n\nBook the rig.' })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    const trainer = await trainerOf(courseId)
    expect((await req(trainer, 'GET', `/api/training/courses/${courseId}/notes`)).body).toEqual({ notes: '## Before the session\n\nBook the rig.', edit: false })
    expect((await req(trainer, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: 'Mine now' })).status).toBe(403)

    const audit = await rows<{ action: string }>('SELECT action FROM core_audit WHERE record_id = ? AND detail LIKE \'%trainerNotes%\'', courseId)
    expect(audit).toHaveLength(1)
  })

  it('keeps them from learners and out of the course itself', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    await req(manager, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: 'Secret answers' })
    const learner = await someone(['training.course.view'])
    const read = await req(learner, 'GET', `/api/training/courses/${courseId}/notes`)
    expect(read.status).toBe(403)
    expect(read.body.code).toBe('core.access.denied')
    expect(JSON.stringify((await req(manager, 'GET', `/api/training/courses/${courseId}`)).body)).not.toContain('Secret answers')
  })

  it('clears them with null and refuses notes that are too long', async () => {
    const manager = await someone(MANAGER)
    const { courseId } = await liveCourse(manager)
    await req(manager, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: 'Something' })
    expect((await req(manager, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: null })).status).toBe(200)
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}/notes`)).body.notes).toBeNull()
    expect((await req(manager, 'PUT', `/api/training/courses/${courseId}/notes`, { notes: 'x'.repeat(20_001) })).status).toBe(422)
  })
})
