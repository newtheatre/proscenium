// Images in lesson sections (K10, TR-39): uploaded to the course's slot, described, attached to the
// course, and named in a section's text by an image line. Only the course's own ready images count.
import { all, refuse, type UnitView } from '#kit'
import { attachFile, fileUrl } from '#modules/core'
import { imageIds } from '../shared/lesson-images'

export const LESSON_MEDIA = 'training.lesson-media'

export type LessonImages = Record<string, { url: string, alt: string }>

/** The course's own images among those named: ready, attached and described. */
export async function lessonImages(courseId: string, bodies: (string | null)[]): Promise<LessonImages> {
  const ids = [...new Set(bodies.flatMap(b => imageIds(b)))]
  if (!ids.length) return {}
  const rows = await all<{ id: string, alt_text: string | null }>(`SELECT id, alt_text FROM core_files WHERE owner_type = 'training.course' AND owner_id = ? AND slot = ?
    AND state = 'ready' AND attached_at IS NOT NULL AND id IN (SELECT value FROM json_each(?))`, courseId, LESSON_MEDIA, JSON.stringify(ids))
  return Object.fromEntries(rows.filter(r => r.alt_text?.trim()).map(r => [r.id, { url: fileUrl(r.id), alt: r.alt_text!.trim() }]))
}

/** Refuses a section whose text names an image that is not one of the course's, ready and described. */
export async function checkLessonImages(courseId: string, bodies: (string | null)[]): Promise<void> {
  const usable = await lessonImages(courseId, bodies)
  if (bodies.flatMap(b => imageIds(b)).some(id => !usable[id])) {
    refuse('training.section.image', 'A section names an image that is not one of this course\'s.', { status: 422, remedy: 'Add the image again with "Add an image".' })
  }
}

/** K10's "Add an image": an uploaded, described image attached to the course; the line to write is answered. */
export async function addLessonImage(unit: UnitView, courseId: string, fileId: string): Promise<string> {
  const file = await attachFile(unit, fileId, { slot: LESSON_MEDIA, ownerType: 'training.course', ownerId: courseId })
  if (!file.alt_text?.trim()) refuse('core.files.alt-text-required', 'Describe the image for people who cannot see it before it is used.', { status: 422, fields: { altText: 'required' } })
  unit.audit({ action: 'update', record: ['training.course', courseId], detail: { image: fileId } })
  return `::image ${fileId}`
}
