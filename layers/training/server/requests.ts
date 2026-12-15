// Asking for a course with no session planned (UI/UX pass 3, M3): one open request a person and
// course, counted for trainers (M7) and managers (K2), answered and told when a session is published.
import { all, first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { notify } from '#modules/core'
import { courseOrRefuse } from './courses'
import { whenOf } from './when'

export interface CourseRequests { courseId: string, title: string, slug: string, count: number }

/** Asks for a live course on the actor's behalf; asking again while a request is open changes nothing. */
export async function askForCourse(unit: UnitView, actor: Actor, courseId: string): Promise<void> {
  const course = await courseOrRefuse(courseId)
  if (course.status !== 'live') refuse('training.course.not-found', 'There is no such course.', { status: 404 })
  const open = await first('SELECT 1 AS x FROM training_sessions WHERE course_id = ? AND status = \'published\' AND starts_at > ?', courseId, nowMs())
  if (open) refuse('training.course-request.session-open', 'A session of this course is planned: book a place on it instead.', { status: 409 })
  unit.add({
    sql: `INSERT INTO training_course_requests (id, course_id, account_id, created_at) SELECT ?1, ?2, ?3, ?4
      WHERE NOT EXISTS (SELECT 1 FROM training_course_requests WHERE course_id = ?2 AND answered_at IS NULL AND account_id IN (${accountScopeSql('?3')}))`,
    params: [newId('tcrq'), courseId, actor.accountId, nowMs()],
  })
}

/** When the person's open request for the course was made, if they have one. */
export async function requestedAt(courseId: string, accountId: string | undefined): Promise<number | null> {
  if (!accountId) return null
  const row = await first<{ at: number }>(
    `SELECT min(created_at) AS at FROM training_course_requests WHERE course_id = ?1 AND answered_at IS NULL AND account_id IN (${accountScopeSql('?2')})`,
    courseId, accountId,
  )
  return row?.at ?? null
}

// After a merge one person may hold an open request under each account, so people are counted
// and told by their survivor (merged_into_id names the final one), never by request.
const PERSON = 'coalesce((SELECT a.merged_into_id FROM core_accounts a WHERE a.id = r.account_id), r.account_id)'

/** People with an open request, by course, for the courses given; a course nobody asked for is left out. */
export async function requestCounts(courseIds: readonly string[]): Promise<Map<string, number>> {
  if (!courseIds.length) return new Map()
  const rows = await all<{ courseId: string, n: number }>(
    `SELECT r.course_id AS courseId, count(DISTINCT ${PERSON}) AS n FROM training_course_requests r
      WHERE r.answered_at IS NULL AND r.course_id IN (SELECT value FROM json_each(?)) GROUP BY r.course_id`,
    JSON.stringify(courseIds),
  )
  return new Map(rows.map(r => [r.courseId, r.n]))
}

/** Tells everyone waiting on the course that a session is planned, and answers their requests, in the publishing unit. */
export async function answerRequests(unit: UnitView, session: { id: string, courseId: string, courseTitle: string, startsAt: number }): Promise<void> {
  const waiting = await all<{ id: string, accountId: string }>(
    `SELECT r.id, ${PERSON} AS accountId FROM training_course_requests r WHERE r.course_id = ? AND r.answered_at IS NULL ORDER BY r.created_at, r.id`,
    session.courseId,
  )
  if (!waiting.length) return
  unit.add({
    sql: 'UPDATE training_course_requests SET answered_at = ? WHERE id IN (SELECT value FROM json_each(?)) AND answered_at IS NULL',
    params: [nowMs(), JSON.stringify(waiting.map(w => w.id))],
  })
  const firstEach = new Map<string, string>()
  for (const w of waiting) if (!firstEach.has(w.accountId)) firstEach.set(w.accountId, w.id)
  await notify(unit, 'training.course-session-published', {
    to: [...firstEach].map(([accountId, requestId]) => ({ accountId, dedupeKey: requestId })),
    variables: { course: session.courseTitle, when: await whenOf(session), sessionId: session.id },
    subject: ['training.session', session.id],
  })
}
