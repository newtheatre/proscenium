// What a learner reads in the members' area (second-round part 5, M1 to M5; amended part 5, M1 to
// M3): the catalogue with their own standing on each course, one course with an action per step,
// and their training at a glance. Only ever the caller's rows.
import { all, first, nowMs, refuse, useSetting } from '#kit'
import { listTerms } from '#modules/core'
import { accountScopeSql } from '#kit/accounts'
import { waysToLearn, type PlaceState, type StepKind, type Way } from '../shared/states'
import { CATEGORIES, getCourse, stepsOf, type Course, type Step } from './courses'
import { firstCoursesFor, type FirstCourseHeld } from './first'
import { lessonFor, lessonReached } from './lessons'
import { progressOn, recordsOf, type RecordView, type StepProgress } from './progress'
import { quizState } from './quizzes'
import { requestedAt } from './requests'
import { listSessions, placeFor, placesOfPerson, type Session } from './sessions'
import { stepSource } from './sources'
import type { Actor } from '#kit'

const SECOND = 1000 // not-policy: settings are whole seconds

/** Where the person stands on a course, in the words a badge shows (part 5, "Status words"). */
export type MyStatus = 'current' | 'expiring' | 'ends-early' | 'lapsed' | 'revoked' | 'in-progress' | 'not-started'

export interface MyCourse {
  status: MyStatus
  record: Pick<RecordView, 'id' | 'awardedAt' | 'expiresAt' | 'standing' | 'cutReason'> | null
  done: number
  of: number
}

function statusOf(record: RecordView | undefined, done: number): MyStatus {
  if (record?.standing === 'current' || record?.standing === 'expiring') return record.cutReason ? 'ends-early' : record.standing
  if (record?.standing === 'lapsed' || record?.standing === 'revoked') return done ? 'in-progress' : record.standing
  return done ? 'in-progress' : 'not-started'
}

/** Whether the person has reached a lesson section, tried a quiz or sent evidence waiting to be checked on the course. */
async function triedAlone(courseId: string, accountId: string): Promise<boolean> {
  return !!await first<{ x: number }>(
    `SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM training_quiz_attempts a WHERE a.course_id = ?1 AND a.kind = 'attempt' AND a.account_id IN (${accountScopeSql('?2')}))
      OR EXISTS (SELECT 1 FROM training_evidence e WHERE e.course_id = ?1 AND e.state = 'submitted' AND e.account_id IN (${accountScopeSql('?2')}))
      OR EXISTS (SELECT 1 FROM training_lesson_progress p JOIN training_course_steps st ON st.id = p.step_id JOIN training_course_versions v ON v.id = st.version_id
        WHERE v.course_id = ?1 AND p.account_id IN (${accountScopeSql('?2')}))`,
    courseId, accountId,
  )
}

/** Begun means any sign-off counted, even part of a step done several times, a place held, a lesson or quiz tried, or evidence sent. */
async function hasBegun(courseId: string, accountId: string, steps: StepProgress[]): Promise<boolean> {
  return steps.some(s => s.done > 0) || (await placesOfPerson(accountId)).some(p => p.session.courseId === courseId) || await triedAlone(courseId, accountId)
}

async function mine(course: Course, accountId: string, records: RecordView[]): Promise<MyCourse> {
  const record = records.find(r => r.courseId === course.id && r.standing !== 'superseded')
  const progress = course.liveVersionId ? await progressOn(course, accountId) : null
  const done = progress?.steps.filter(s => s.met).length ?? 0
  const held = record?.standing === 'current' || record?.standing === 'expiring'
  const begun = await hasBegun(course.id, accountId, progress?.steps ?? [])
  return {
    status: statusOf(record, held || !begun ? 0 : 1),
    record: record ? { id: record.id, awardedAt: record.awardedAt, expiresAt: record.expiresAt, standing: record.standing, cutReason: record.cutReason } : null,
    done,
    of: progress?.steps.length ?? 0,
  }
}

export interface CatalogueRow {
  id: string
  slug: string
  title: string
  summary: string | null
  category: { id: string, label: string } | null
  ways: Way[]
  mine: MyCourse | null
  /** For a course with a session step, its soonest session still taking sign-ups. */
  nextSession: NextSession | null
  /** Whether a step needs a session, so "no sessions planned" can be said. */
  needsSession: boolean
  durationMinutes: number | null
}

/** M2: live courses, each with its ways to learn and the person's own standing. */
export async function catalogue(accountId: string | undefined): Promise<CatalogueRow[]> {
  const courses = (await all<{ id: string }>('SELECT id FROM training_courses WHERE status = \'live\' ORDER BY lower(title)'))
  const records = accountId ? await recordsOf(accountId) : []
  // Retired categories still name the courses that kept them.
  const labels = new Map((await listTerms(CATEGORIES, { includeRetired: true })).map(t => [t.id, t.label]))
  const out: CatalogueRow[] = []
  for (const { id } of courses) {
    const course = (await getCourse(id))!
    const kinds = course.liveVersionId ? (await stepsOf(course.liveVersionId)).map(s => s.kind) : []
    const needsSession = kinds.includes('session')
    const category = course.categoryTermId && labels.has(course.categoryTermId) ? { id: course.categoryTermId, label: labels.get(course.categoryTermId)! } : null
    out.push({ id, slug: course.slug, title: course.title, summary: course.summary, category, ways: waysToLearn(kinds), mine: accountId ? await mine(course, accountId, records) : null, nextSession: needsSession ? await nextSessionOf(id) : null, needsSession, durationMinutes: course.durationMinutes })
  }
  return out
}

/** What the person does next on a step, by its kind (amended part 5, M3). */
export type StepAction
  = | { kind: 'session', place: { sessionId: string, startsAt: number, state: PlaceState } | null }
    | { kind: 'trainer' }
    | { kind: 'reading', materialUrl: string | null, materialFileId: string | null }
    | { kind: 'lesson', reached: number, sections: number }
    | { kind: 'quiz', tries: number | null, used: number, nextTryAt: number | null }
    | { kind: 'certificate' | 'declaration', waiting: boolean, lastReason: string | null, expiry: Step['evidenceExpiry'], file: Step['evidenceFile'], qualifications: NonNullable<Step['qualifications']>, otherQualification: boolean, hasQuestions: boolean }
    | { kind: 'activity', source: string | null }

export interface MyStep {
  id: string
  position: number
  title: string
  kind: StepKind
  guidance: string | null
  needed: number
  done: number
  met: boolean
  action: StepAction
}

type ActionBuilder = (actor: Actor, course: Course, step: Step) => Promise<StepAction> | StepAction

async function evidenceAction(actor: Actor, _course: Course, step: Step): Promise<StepAction> {
  const last = actor.accountId
    ? await first<{ state: string, reason: string | null }>(`SELECT state, reject_reason AS reason FROM training_evidence WHERE step_id = ?1 AND account_id IN (${accountScopeSql('?2')}) ORDER BY created_at DESC LIMIT 1`, step.id, actor.accountId)
    : null
  return {
    kind: step.kind as 'certificate' | 'declaration',
    waiting: last?.state === 'submitted',
    lastReason: last?.state === 'rejected' ? last.reason : null,
    expiry: step.evidenceExpiry,
    file: step.evidenceFile,
    qualifications: step.qualifications ?? [],
    otherQualification: step.otherQualification ?? true,
    hasQuestions: !!step.formVersionId,
  }
}

/** What the person does next on a step, one builder per kind. */
const ACTIONS: Record<StepKind, ActionBuilder> = {
  // Places are given to the session steps not yet met afterwards, in order (placeSessionSteps).
  session: () => ({ kind: 'session', place: null }),
  practical: () => ({ kind: 'trainer' }),
  reading: (_actor, _course, step) => ({ kind: 'reading', materialUrl: step.materialUrl, materialFileId: step.materialFileId }),
  lesson: async (actor, course, step) => {
    const lesson = await lessonFor(actor, course.id, step.id)
    return { kind: 'lesson', reached: lesson.sections.filter(s => s.reached).length, sections: lesson.sections.length }
  },
  quiz: async (actor, course, step) => {
    const state = actor.accountId ? await quizState(actor.accountId, course.id, step) : null
    return { kind: 'quiz', tries: step.maxAttempts, used: state?.used ?? 0, nextTryAt: state?.nextTryAt ?? null }
  },
  certificate: evidenceAction,
  declaration: evidenceAction,
  activity: async (_actor, _course, step) => {
    const source = step.sourceId ? await stepSource(step.sourceId) : null
    return { kind: 'activity', source: source ? await source.describe(step.sourceParams ?? {}) : null }
  },
}

const actionFor = (actor: Actor, course: Course, step: Step) => ACTIONS[step.kind](actor, course, step)

/**
 * Gives the person's places to come on the course to its session steps not yet met, soonest place to
 * the first such step, since each attended session signs off the next session step (S6).
 */
async function placeSessionSteps(accountId: string | undefined, courseId: string, steps: MyStep[]): Promise<void> {
  if (!accountId) return
  const places = (await placesOfPerson(accountId)).filter(p => p.session.courseId === courseId && (p.state === 'booked' || p.state === 'waiting'))
  for (const step of steps) {
    if (step.action.kind !== 'session' || step.met) continue
    const place = places.shift()
    if (place) step.action = { kind: 'session', place: { sessionId: place.sessionId, startsAt: place.session.startsAt, state: place.state } }
  }
}

export interface LearnerCourse {
  course: Pick<Course, 'id' | 'slug' | 'title' | 'summary' | 'expires' | 'validFor' | 'selfSignUp' | 'durationMinutes'>
  ways: Way[]
  mine: MyCourse | null
  steps: MyStep[]
  /** Sessions to come, each with the person's own place on it, if any. */
  sessions: (Session & { placesLeft: number, mine: PlaceState | null })[]
  changes: { number: number, publishedAt: number | null, changeKind: string | null, changeNote: string | null }[]
  first: FirstCourseHeld[]
  /** When the person asked for the course, while no session has answered them. */
  requestedAt: number | null
}

/** M3: one live course by its address, with the person's progress and an action on each step. */
export async function learnerCourse(actor: Actor, slug: string): Promise<LearnerCourse> {
  const row = await first<{ id: string }>('SELECT id FROM training_courses WHERE slug = ? AND status != \'unpublished\'', slug)
  const course = row ? await getCourse(row.id) : null
  if (!course?.liveVersionId) refuse('training.course.not-found', 'There is no such course.', { status: 404 })
  const steps = await stepsOf(course.liveVersionId)
  const progress = actor.accountId ? await progressOn(course, actor.accountId) : null
  const out: MyStep[] = []
  for (const step of steps) {
    const p = progress?.steps.find(s => s.stepId === step.id)
    out.push({ id: step.id, position: step.position, title: step.title, kind: step.kind, guidance: step.guidance, needed: step.timesRequired, done: p?.done ?? 0, met: p?.met ?? false, action: await actionFor(actor, course, step) })
  }
  await placeSessionSteps(actor.accountId, course.id, out)
  const held = new Map(actor.accountId ? (await placesOfPerson(actor.accountId)).map(p => [p.sessionId, p.state]) : [])
  const sessions = (await listSessions({ courseId: course.id, from: nowMs(), unpublished: false })).map(s => ({ ...s, placesLeft: Math.max(0, s.capacity - s.placesTaken), mine: held.get(s.id) ?? null }))
  const changes = await all<LearnerCourse['changes'][number]>(
    'SELECT number, published_at AS publishedAt, change_kind AS changeKind, change_note AS changeNote FROM training_course_versions WHERE course_id = ? AND status != \'in-preparation\' ORDER BY number DESC',
    course.id,
  )
  return {
    course: { id: course.id, slug: course.slug, title: course.title, summary: course.summary, expires: course.expires, validFor: course.validFor, selfSignUp: course.selfSignUp, durationMinutes: course.durationMinutes },
    ways: waysToLearn(steps.map(s => s.kind)),
    mine: actor.accountId ? await mine(course, actor.accountId, await recordsOf(actor.accountId)) : null,
    steps: out,
    sessions,
    changes,
    first: await firstCoursesFor(course.id, actor.accountId),
    requestedAt: await requestedAt(course.id, actor.accountId),
  }
}

export interface NextSession { id: string, startsAt: number, placesLeft: number }

/** The soonest published session of a course still taking sign-ups, for a renewal nudge (M1). */
export async function nextSessionOf(courseId: string): Promise<NextSession | null> {
  const closes = (await useSetting('training.sessions.sign-up-closes-before') as number) * SECOND
  return first<NextSession>(
    'SELECT id, starts_at AS startsAt, max(0, capacity - places_taken) AS placesLeft FROM training_sessions WHERE course_id = ? AND status = \'published\' AND sign_up = \'open\' AND starts_at > ? ORDER BY starts_at LIMIT 1',
    courseId, nowMs() + closes,
  )
}

export interface MyTraining {
  /** Held or recently held, newest first: one per course, the latest that is not superseded. */
  records: (RecordView & { slug: string, myStatus: MyStatus, nextSession: NextSession | null })[]
  places: Awaited<ReturnType<typeof placesOfPerson>>
  inProgress: InProgress[]
  notApproved: { evidenceId: string, courseId: string, slug: string, title: string, reason: string | null }[]
  warnBefore: number
}

/** A course part-way through (M1): with the lesson the person is in the middle of, or the quiz they must wait to try again. */
export interface InProgress {
  courseId: string
  slug: string
  title: string
  done: number
  of: number
  lesson: { stepId: string, title: string, reached: number, sections: number } | null
  quiz: { stepId: string, title: string, from: number } | null
}

/** The first lesson not yet signed off that the person has opened, with how many sections they reached. */
async function lessonUnderway(accountId: string, courseId: string, steps: StepProgress[]): Promise<InProgress['lesson']> {
  for (const step of steps.filter(s => s.kind === 'lesson' && !s.met)) {
    const { reached, sections } = await lessonReached(accountId, courseId, step.stepId)
    if (reached > 0) return { stepId: step.stepId, title: step.title, reached, sections }
  }
  return null
}

/** The first quiz not yet passed whose tries are used up, with when the next opens (Q3). */
async function quizShut(accountId: string, course: Course, steps: StepProgress[]): Promise<InProgress['quiz']> {
  const live = await stepsOf(course.liveVersionId!)
  for (const step of steps.filter(s => s.kind === 'quiz' && !s.met)) {
    const found = live.find(l => l.id === step.stepId)
    const state = found ? await quizState(accountId, course.id, found) : null
    if (state?.nextTryAt != null && !state.passed) return { stepId: step.stepId, title: step.title, from: state.nextTryAt }
  }
  return null
}

/** A course the person has begun and does not hold now, with how far they are; null otherwise. */
async function inProgressOn(courseId: string, accountId: string, held: RecordView | undefined): Promise<InProgress | null> {
  if (held && (held.standing === 'current' || held.standing === 'expiring') && !held.cutReason) return null
  const course = await getCourse(courseId)
  if (!course?.liveVersionId) return null
  const progress = await progressOn(course, accountId)
  if (progress.complete) return null
  const lesson = await lessonUnderway(accountId, courseId, progress.steps)
  const quiz = await quizShut(accountId, course, progress.steps)
  if (!progress.steps.some(s => s.done > 0) && !lesson && !quiz) return null
  return { courseId, slug: course.slug, title: course.title, done: progress.steps.filter(s => s.met).length, of: progress.steps.length, lesson, quiz }
}

/** M1 and M5: what the person holds, what they are part-way through, their places and any evidence turned down. */
export async function myTraining(accountId: string): Promise<MyTraining> {
  const records = await recordsOf(accountId)
  const latest = new Map<string, RecordView>()
  for (const r of records) if (r.standing !== 'superseded' && !latest.has(r.courseId)) latest.set(r.courseId, r)
  const slugs = new Map((await all<{ id: string, slug: string }>('SELECT id, slug FROM training_courses')).map(c => [c.id, c.slug]))
  // Begun: anything signed off, any lesson section reached, or any quiz tried, on a live course.
  const started = await all<{ courseId: string }>(
    `SELECT DISTINCT c.id AS courseId FROM training_courses c WHERE c.status = 'live' AND (
        EXISTS (SELECT 1 FROM training_sign_offs s WHERE s.course_id = c.id AND s.account_id IN (${accountScopeSql('?1')}) AND s.kind != 'void')
        OR EXISTS (SELECT 1 FROM training_quiz_attempts a WHERE a.course_id = c.id AND a.kind = 'attempt' AND a.account_id IN (${accountScopeSql('?1')}))
        OR EXISTS (SELECT 1 FROM training_lesson_progress p JOIN training_course_steps st ON st.id = p.step_id JOIN training_course_versions v ON v.id = st.version_id
          WHERE v.course_id = c.id AND p.account_id IN (${accountScopeSql('?1')})))`,
    accountId,
  )
  const inProgress: MyTraining['inProgress'] = []
  for (const { courseId } of started) {
    const item = await inProgressOn(courseId, accountId, latest.get(courseId))
    if (item) inProgress.push(item)
  }
  const notApproved = await all<MyTraining['notApproved'][number]>(
    `SELECT e.id AS evidenceId, e.course_id AS courseId, c.slug, c.title, e.reject_reason AS reason FROM training_evidence e JOIN training_courses c ON c.id = e.course_id
      WHERE e.account_id IN (${accountScopeSql('?1')}) AND e.state = 'rejected'
        AND NOT EXISTS (SELECT 1 FROM training_evidence n WHERE n.step_id = e.step_id AND n.account_id = e.account_id AND n.created_at > e.created_at)
      ORDER BY e.decided_at DESC`,
    accountId,
  )
  const held: MyTraining['records'] = []
  for (const r of latest.values()) {
    const myStatus = statusOf(r, 0)
    const renew = myStatus === 'expiring' || myStatus === 'lapsed' || myStatus === 'ends-early'
    held.push({ ...r, slug: slugs.get(r.courseId) ?? '', myStatus, nextSession: renew ? await nextSessionOf(r.courseId) : null })
  }
  return {
    records: held,
    places: await placesOfPerson(accountId),
    inProgress,
    notApproved,
    warnBefore: await useSetting('training.records.warn-before') as number * SECOND,
  }
}

/** The person's training record for the course when they hold it now (current or running out), so a session can say so before they book (M4). */
export async function heldNow(courseId: string, accountId: string | undefined): Promise<{ expiresAt: number | null } | null> {
  if (!accountId) return null
  const record = (await recordsOf(accountId)).find(r => r.courseId === courseId && (r.standing === 'current' || r.standing === 'expiring'))
  return record ? { expiresAt: record.expiresAt } : null
}

export interface SessionTimes {
  /** When the person can no longer sign up here. */
  signUpClosesAt: number
  /** When the person can no longer cancel a booked place here; the start for a place that came up from the waiting list. */
  cancelUntil: number
  waitingList: boolean
  /** Their place in the waiting list, from 1, while they are waiting. */
  position: number | null
  /** The next published session of the course after this one, offered when this one is full. */
  next: { id: string, startsAt: number } | null
}

/** M4: the times that decide which action a person has on a session, and their place in line. */
export async function sessionTimes(session: Session, accountId: string | undefined): Promise<SessionTimes> {
  const place = accountId ? await placeFor(session.id, accountId) : null
  const promoted = place?.state === 'booked' && place.waitingSince !== null
  const position = place?.state === 'waiting'
    ? (await first<{ n: number }>('SELECT count(*) AS n FROM training_session_places WHERE session_id = ? AND state = \'waiting\' AND waiting_since <= ?', session.id, place.waitingSince))?.n ?? null
    : null
  const next = await first<{ id: string, startsAt: number }>(
    'SELECT id, starts_at AS startsAt FROM training_sessions WHERE course_id = ? AND status = \'published\' AND starts_at > ? ORDER BY starts_at LIMIT 1',
    session.courseId, session.startsAt,
  )
  return {
    signUpClosesAt: session.startsAt - (await useSetting('training.sessions.sign-up-closes-before') as number) * SECOND,
    cancelUntil: session.startsAt - (promoted ? 0 : (await useSetting('training.sessions.cancel-until') as number) * SECOND),
    waitingList: await useSetting('training.sessions.waiting-list') as boolean,
    position,
    next,
  }
}
