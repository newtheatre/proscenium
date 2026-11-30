// Images in lesson sections (K10, TR-39): uploaded to the course's slot, described, named in a
// section's text by an image line, and read only by people who may open the course's lessons.
import { beforeEach, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { mayReadRecordFile } from '../../../core/server/files/service'
import { MANAGER, ready, req, someone } from './stage'

beforeEach(ready)

async function uploaded(courseId: string, altText: string | null): Promise<string> {
  const id = newId('fil')
  await rows(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, alt_text, created_at)
    VALUES (?, ?, 'training.course', ?, 'training.lesson-media', 0, 'internal', 'image/png', 3, 'x', 'record', 'ready', ?, 0)`, id, `files/${id}`, courseId, altText)
  return id
}
async function lessonCourse() {
  const manager = await someone(MANAGER)
  const made = await req(manager, 'POST', '/api/training/courses', { title: `Pictures ${Math.random().toString(36).slice(2, 8)}`, expires: false })
  const steps = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps: [{ kind: 'lesson', title: 'The fly floor' }] })
  return { manager, courseId: made.body.courseId as string, stepId: steps.body.stepIds[0] as string }
}

describe('lesson images (K10, TR-39)', () => {
  it('adds a described image, refuses one that is not the course\'s, and shows it in the lesson', async () => {
    const { manager, courseId, stepId } = await lessonCourse()
    const bare = await uploaded(courseId, null)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/images`, { fileId: bare })).body.code).toBe('core.files.alt-text-required')
    const photo = await uploaded(courseId, 'The pin rail, stage left')
    const added = await req(manager, 'POST', `/api/training/courses/${courseId}/images`, { fileId: photo })
    expect(added.body).toEqual({ line: `::image ${photo}` })

    const other = await lessonCourse()
    const theirs = await uploaded(other.courseId, 'Not this course')
    await req(other.manager, 'POST', `/api/training/courses/${other.courseId}/images`, { fileId: theirs })
    const path = `/api/training/courses/${courseId}/steps/${stepId}/sections`
    const wrong = await req(manager, 'PUT', path, { sections: [{ kind: 'content', title: 'Rail', body: `Look.\n\n::image ${theirs}` }] })
    expect(wrong.body.code).toBe('training.section.image')

    const saved = await req(manager, 'PUT', path, { sections: [{ kind: 'content', title: 'Rail', body: `Look.\n\n${added.body.line}\n\nThen tie off.` }] })
    expect(saved.status, JSON.stringify(saved.body)).toBe(200)
    expect((await req(manager, 'GET', path)).body.images).toEqual({ [photo]: { url: `/files/${photo}`, alt: 'The pin rail, stage left' } })
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})).status).toBe(200)
    const learner = await someone(['training.course.view'])
    expect((await req(learner, 'GET', `/api/training/courses/${courseId}/steps/${stepId}/lesson`)).body.images).toEqual({ [photo]: { url: `/files/${photo}`, alt: 'The pin rail, stage left' } })
  })

  it('lets someone who may view the course read the image, and nobody else', async () => {
    const { courseId } = await lessonCourse()
    const photo = await uploaded(courseId, 'A cleat')
    const row = { id: photo, slot: 'training.lesson-media', owner_type: 'training.course', owner_id: courseId }
    expect(await inContext(async () => mayReadRecordFile(await someone(['training.course.view']), row))).toBe(true)
    expect(await inContext(async () => mayReadRecordFile(await someone([]), row))).toBe(false)
  })
})
