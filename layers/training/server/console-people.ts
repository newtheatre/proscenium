// What the console's people screens read (K5 to K7): each person's latest training record per
// course with its standing, the matrix of people against competencies, and one person's training.
import { and, count, eq, sql, type SQL } from 'drizzle-orm'
import { all, can, nowMs, useDb, useSetting, type Actor } from '#kit'
import { ANONYMOUS_ACCOUNT } from '#kit/db'
import { courses, records } from './db/schema'
import { myEvidence } from './evidence'
import { myTraining } from './learner'
import { competenciesOf, verdicts } from './verdicts'
import type { CourseRead } from './console'

const SECOND = 1000 // not-policy: settings are whole seconds

/** The words a row's standing badge carries (part 5, "Status words"). */
export type RowStanding = 'current' | 'expiring' | 'ends-early' | 'lapsed' | 'revoked'

export async function warnBefore(): Promise<number> {
  return await useSetting('training.records.warn-before') as number * SECOND
}

export function rowStanding(r: { status: string, expiresAt: number | null, cutReason: string | null }, at: number, warn: number): RowStanding {
  if (r.status === 'revoked') return 'revoked'
  if (r.expiresAt !== null && r.expiresAt < at) return 'lapsed'
  if (r.cutReason) return 'ends-early'
  return r.expiresAt !== null && r.expiresAt - warn <= at ? 'expiring' : 'current'
}

// The latest record of each account and course that a later one has not replaced. The anonymous
// account's records were many people's, so each stands as its own row.
const DETACHED = sql`training_records.account_id = ${ANONYMOUS_ACCOUNT}` // exact-account: the one anonymous account, never merged
const LATEST = sql`training_records.status != 'superseded' AND (${DETACHED} OR NOT EXISTS (SELECT 1 FROM training_records n
  WHERE n.account_id = training_records.account_id AND n.course_id = training_records.course_id AND n.status != 'superseded' AND n.awarded_at > training_records.awarded_at))`
// The anonymous account has no row in core_accounts, so it answers as itself.
const PERSON = sql<string>`coalesce((SELECT coalesce(a.merged_into_id, a.id) FROM core_accounts a WHERE a.id = training_records.account_id), training_records.account_id)`
const NAME = sql<string | null>`(SELECT s.name FROM core_accounts a JOIN core_accounts s ON s.id = coalesce(a.merged_into_id, a.id) WHERE a.id = training_records.account_id)`

/** One page of K5. `found` is Identity's subquery of the accounts a person search matched; filtered by a competency, each row names the way it is held through (R11). */
export async function recordRows(read: CourseRead, found?: SQL, competencyId?: string) {
  const where = and(read.where(), LATEST, found ? sql`${records.accountId} IN (${found})` : undefined)
  const db = useDb()
  const rows = await db.select({
    id: records.id,
    personId: PERSON,
    name: NAME,
    courseId: records.courseId,
    courseTitle: courses.title,
    status: records.status,
    cutReason: records.cutReason,
    awardedAt: records.awardedAt,
    expiresAt: records.expiresAt,
  }).from(records).innerJoin(courses, eq(courses.id, records.courseId)).where(where).orderBy(...read.orderBy(), records.id).limit(read.limit).offset(read.offset)
  const [{ n: total }] = await db.select({ n: count() }).from(records).innerJoin(courses, eq(courses.id, records.courseId)).where(where) as [{ n: number }]
  const at = nowMs()
  const warn = await warnBefore()
  const through = competencyId ? new Map((await verdicts([...new Set(rows.map(r => r.personId))], [competencyId], at)).map(v => [v.account, v.met ? v.heldBy : null])) : null
  return { rows: rows.map(({ status, cutReason, ...r }) => ({ ...r, standing: rowStanding({ status, cutReason, expiresAt: r.expiresAt }, at, warn), heldThrough: through?.get(r.personId) ?? null })), total }
}

/** What K5's filters choose from: courses that have records, and active competencies. */
export async function recordOptions(actor: Actor) {
  return {
    courses: await all<{ value: string, label: string }>('SELECT id AS value, title AS label FROM training_courses WHERE status != \'unpublished\' ORDER BY lower(title)'),
    competencies: await all<{ value: string, label: string }>('SELECT id AS value, title AS label FROM training_competencies WHERE status = \'active\' ORDER BY lower(title)'),
    canExport: (await can(actor, 'training.record.export')).allowed,
  }
}

export type Cell = 'held' | 'expiring' | 'lapsed' | 'not-held'
export interface MatrixQuery { found?: SQL, competencyId?: string, withinDays?: number, limit: number, offset: number }

const DAY = 86_400_000 // not-policy: a day in milliseconds

/** The courses each active competency's active routes name, by competency. */
async function competencyCourses(ids: string[]): Promise<Map<string, Set<string>>> {
  const rows = await all<{ competencyId: string, courseId: string }>(
    `SELECT r.competency_id AS competencyId, i.course_id AS courseId FROM training_route_items i JOIN training_competency_routes r ON r.id = i.route_id
      WHERE r.status = 'active' AND i.course_id IS NOT NULL AND r.competency_id IN (SELECT value FROM json_each(?1))`,
    JSON.stringify(ids),
  )
  const map = new Map<string, Set<string>>()
  for (const r of rows) map.set(r.competencyId, (map.get(r.competencyId) ?? new Set()).add(r.courseId))
  return map
}

/** People down (anyone with a record of a course the columns name), competencies across (K7). */
export async function matrix(q: MatrixQuery, at = nowMs()) {
  const columns = await all<{ id: string, title: string }>(
    'SELECT id, title FROM training_competencies WHERE status = \'active\' AND (?1 IS NULL OR id = ?1) ORDER BY lower(title)', q.competencyId ?? null)
  const ids = columns.map(c => c.id)
  const byCompetency = await competencyCourses(ids)
  const courseIds = [...new Set([...byCompetency.values()].flatMap(s => [...s]))]
  const within = q.withinDays ? sql` AND r.status = 'awarded' AND r.expires_at >= ${at} AND r.expires_at < ${at + q.withinDays * DAY}` : sql``
  const people = sql`SELECT coalesce(a.merged_into_id, a.id) AS id FROM training_records r JOIN core_accounts a ON a.id = r.account_id
    WHERE r.status != 'superseded' AND r.course_id IN (SELECT value FROM json_each(${JSON.stringify(courseIds)}))${within}${q.found ? sql` AND r.account_id IN (${q.found})` : sql``}` // exact-account: findAccounts already answers every merged account
  const db = useDb()
  const rows = await db.all<{ id: string, name: string | null }>(sql`SELECT p.id, p.name FROM core_accounts p WHERE p.id IN (${people}) ORDER BY lower(coalesce(p.name, '')), p.id LIMIT ${q.limit} OFFSET ${q.offset}`)
  const [counted] = await db.all<{ n: number }>(sql`SELECT count(*) AS n FROM core_accounts p WHERE p.id IN (${people})`)
  const total = counted?.n ?? 0
  const found = await verdicts(rows.map(r => r.id), ids, at)
  const lapsed = await lapsedCourses(rows.map(r => r.id), courseIds, at)
  const warn = await warnBefore()
  const cell = (account: string, competencyId: string): Cell => {
    const v = found.find(f => f.account === account && f.competencyId === competencyId)
    if (v?.met) return v.until !== null && v.until - warn <= at ? 'expiring' : 'held'
    return [...byCompetency.get(competencyId) ?? []].some(c => lapsed.has(`${account}\u0000${c}`)) ? 'lapsed' : 'not-held'
  }
  return { columns, rows: rows.map(r => ({ id: r.id, name: r.name, cells: Object.fromEntries(ids.map(c => [c, cell(r.id, c)])) as Record<string, Cell> })), total }
}

/** Pairs of person and course whose latest record lapsed, so a cell can say lapsed rather than not held. */
async function lapsedCourses(accountIds: string[], courseIds: string[], at: number): Promise<Set<string>> {
  if (!accountIds.length || !courseIds.length) return new Set()
  const rows = await all<{ account: string, courseId: string }>(
    `SELECT coalesce(a.merged_into_id, a.id) AS account, r.course_id AS courseId FROM training_records r JOIN core_accounts a ON a.id = r.account_id
      WHERE r.status = 'awarded' AND r.expires_at < ?3
        AND coalesce(a.merged_into_id, a.id) IN (SELECT value FROM json_each(?1)) AND r.course_id IN (SELECT value FROM json_each(?2))`,
    JSON.stringify(accountIds), JSON.stringify(courseIds), at,
  )
  return new Set(rows.map(r => `${r.account}\u0000${r.courseId}`))
}

// A cell a spreadsheet would read as a formula starts with a quote mark instead.
function cell(value: string | number | null): string {
  const text = value === null ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export const toCsv = (lines: (string | number | null)[][]) => lines.map(l => l.map(cell).join(',')).join('\n') + '\n'

/** K6: one person's competencies, training records, courses part-way through and evidence, with what the reader may do. */
export async function personTraining(actor: Actor, accountId: string) {
  const mine = await myTraining(accountId)
  const held = await competenciesOf(accountId)
  const titles = new Map((await all<{ id: string, title: string }>('SELECT id, title FROM training_competencies')).map(c => [c.id, c.title]))
  const records = []
  for (const r of mine.records) {
    const revoke = r.status === 'awarded' && (await can(actor, 'training.record.revoke', ['training.record', r.id])).allowed
    records.push({ id: r.id, courseId: r.courseId, courseTitle: r.courseTitle, origin: r.origin, awardedAt: r.awardedAt, expiresAt: r.expiresAt, standing: rowStanding(r, nowMs(), mine.warnBefore), revoke })
  }
  const awardable = []
  for (const c of await all<{ value: string, label: string, expires: number }>('SELECT id AS value, title AS label, expires FROM training_courses WHERE status = \'live\' ORDER BY lower(title)')) {
    if ((await can(actor, 'training.record.award', ['training.course', c.value])).allowed) awardable.push({ ...c, expires: !!c.expires })
  }
  const person = await all<{ name: string | null }>('SELECT name FROM core_accounts WHERE id = ?', accountId)
  return {
    name: person[0]?.name ?? null,
    competencies: held.map(h => ({ id: h.competencyId, title: titles.get(h.competencyId) ?? '', until: h.until, heldBy: h.heldBy })),
    records,
    inProgress: mine.inProgress,
    evidence: await myEvidence(accountId),
    awardable,
    self: actor.accountId === accountId,
  }
}
