// Courses to take first (advisory): a course names others worth holding before it. Nothing is
// refused for want of them; learners see which they hold, and trainers see it on the register.
import { all, nowMs, type UnitView } from '#kit'
import type { CourseState } from '../shared/states'

export interface FirstCourse { id: string, slug: string, title: string, status: CourseState }
export interface FirstCourseHeld extends FirstCourse { held: boolean }

export async function firstCoursesOf(courseId: string): Promise<FirstCourse[]> {
  return all<FirstCourse>(
    'SELECT c.id, c.slug, c.title, c.status FROM training_course_first f JOIN training_courses c ON c.id = f.first_course_id WHERE f.course_id = ? ORDER BY f.position',
    courseId,
  )
}

/** Which of `courseIds` each person holds a current record of now, by account. */
export async function heldAmong(accountIds: string[], courseIds: string[], at = nowMs()): Promise<Map<string, Set<string>>> {
  const held = new Map<string, Set<string>>()
  if (!accountIds.length || !courseIds.length) return held
  const rows = await all<{ accountId: string, courseId: string }>(
    `SELECT a.value AS accountId, r.course_id AS courseId FROM json_each(?1) a JOIN training_records r ON r.account_id IN (SELECT a.value UNION SELECT id FROM core_accounts WHERE merged_into_id = a.value)
      AND r.course_id IN (SELECT value FROM json_each(?2)) AND r.status != 'revoked'
      AND r.awarded_at <= ?3 AND (r.ended_at IS NULL OR r.ended_at > ?3) AND (r.expires_at IS NULL OR r.expires_at >= ?3)`,
    JSON.stringify(accountIds), JSON.stringify(courseIds), at,
  )
  for (const r of rows) held.set(r.accountId, (held.get(r.accountId) ?? new Set()).add(r.courseId))
  return held
}

/** The courses to take first that a learner can open, with whether this person holds each. */
export async function firstCoursesFor(courseId: string, accountId: string | undefined): Promise<FirstCourseHeld[]> {
  const courses = (await firstCoursesOf(courseId)).filter(c => c.status !== 'unpublished')
  const held = accountId ? (await heldAmong([accountId], courses.map(c => c.id))).get(accountId) : undefined
  return courses.map(c => ({ ...c, held: held?.has(c.id) ?? false }))
}

/** Replaces the list in the order given. Every id must name another course, or nothing changes. */
export function saveFirstCourses(unit: UnitView, courseId: string, courseIds: string[]): void {
  unit.add({ sql: 'DELETE FROM training_course_first WHERE course_id = ?', params: [courseId] })
  if (courseIds.length) {
    unit.add({
      sql: 'INSERT INTO training_course_first (course_id, first_course_id, position) SELECT ?1, c.id, j.key + 1 FROM json_each(?2) j JOIN training_courses c ON c.id = j.value WHERE c.id != ?1',
      params: [courseId, JSON.stringify(courseIds)],
    }).expect(courseIds.length, { code: 'training.course.bad-first', reason: 'A course to take first must be another course on this site.' })
  }
  unit.audit({ action: 'update', record: ['training.course', courseId], detail: { fields: ['firstCourses'] } })
}
