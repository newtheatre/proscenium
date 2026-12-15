// To availability.group (Availability part 5): a course's waiting list, everyone waiting for an upcoming
// session of it, planned for by its session managers. Written without Availability's types: Training only uses it.
import { sql } from 'drizzle-orm'
import { can, inAccountScope, nowMs, useDb } from '#kit'

const PREFIX = 'training.course-waiting:'
const courseOf = (groupId: string) => groupId.startsWith(PREFIX) ? groupId.slice(PREFIX.length) : ''
const WAITING = () => sql`FROM training_session_places pl JOIN training_sessions s ON s.id = pl.session_id JOIN training_courses c ON c.id = s.course_id
  WHERE pl.state = 'waiting' AND s.status = 'published' AND s.starts_at > ${nowMs()}`
const manages = async (viewerId: string, courseId: string) => (await can({ kind: 'person', accountId: viewerId }, 'training.session.manage', ['training.course', courseId])).allowed

interface CourseRow { id: string, title: string }

export default {
  prefix: PREFIX,
  async list(viewerId: string) {
    const courses = await useDb().all<CourseRow>(sql`SELECT DISTINCT c.id, c.title ${WAITING()} ORDER BY c.title COLLATE NOCASE, c.id`)
    const out = []
    for (const c of courses) if (await manages(viewerId, c.id)) out.push({ id: `${PREFIX}${c.id}`, label: c.title, hint: 'Waiting list' })
    return out
  },
  // A merged learner is their survivor, as every group's members are.
  members: (groupId: string) => sql`SELECT DISTINCT coalesce((SELECT a.merged_into_id FROM core_accounts a WHERE a.id = pl.account_id), pl.account_id) AS id
    ${WAITING()} AND s.course_id = ${courseOf(groupId)}`,
  canPlan: async (viewerId: string, groupId: string) => !!courseOf(groupId) && manages(viewerId, courseOf(groupId)),
  async groupsOf(accountId: string) {
    const courses = await useDb().all<CourseRow>(sql`SELECT DISTINCT c.id, c.title ${WAITING()} AND ${inAccountScope('pl.account_id', accountId)} ORDER BY c.title COLLATE NOCASE, c.id`)
    return courses.map(c => ({ id: `${PREFIX}${c.id}`, label: `${c.title}: waiting list`, plannedBy: 'Training staff' }))
  },
}
