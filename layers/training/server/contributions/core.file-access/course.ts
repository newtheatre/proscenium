// Lesson images (K10): read by whoever may open the course's lessons, or manage the course.
import { can } from '#kit'
import type { FileAccess } from '#modules/core'

export default {
  canRead: async (actor, record) => (await can(actor, 'training.course.view', ['training.course', record.id])).allowed
    || (await can(actor, 'training.course.manage', ['training.course', record.id])).allowed,
} satisfies FileAccess
