// The course categories a course may be given and the lists filter by, in the theatre's order.
import { defineRoute } from '#kit'
import { courseCategories } from '../../courses'

export default defineRoute({ ability: 'training.course.view', rateLimit: 'default' }, async () => ({ categories: await courseCategories() }))
