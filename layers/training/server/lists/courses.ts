// K1's binding. Search is by title, applied by the route, since titles are few and short. A way to
// learn is any live step of a kind that teaches that way (W1).
import { sql } from 'drizzle-orm'
import { defineListSource } from '#kit'
import { courses } from '../db/schema'
import { coursesList } from '../../shared/lists'
import { WAY_OF, type Way } from '../../shared/states'

const kindsOf = (way: Way) => Object.entries(WAY_OF).filter(([, w]) => w === way).map(([kind]) => kind)

export default defineListSource(coursesList, {
  table: courses,
  filters: {
    status: { column: 'status' },
    category: { column: 'categoryTermId' },
    way: { where: (value: Way) => sql`EXISTS (SELECT 1 FROM training_course_steps s WHERE s.version_id = ${courses.liveVersionId} AND s.kind IN (SELECT value FROM json_each(${JSON.stringify(kindsOf(value))})))` },
  },
  sorts: {
    title: { columns: ['title'], bounded: 10_000 }, // not-policy: the deepest a list pages
  },
  search: { title: false, category: false, status: false, ways: false, version: false, current: false, lapsing: false },
})
