// K5's binding. Standing and "lapsing within" read the clock as the filter is applied; the person
// search goes through Identity's findAccounts in the route.
import { sql } from 'drizzle-orm'
import { defineListSource, nowMs } from '#kit'
import { records } from '../db/schema'
import { recordsList } from '../../shared/lists'

const DAY = 86_400_000 // not-policy: a day in milliseconds

const STANDING: Record<string, () => ReturnType<typeof sql>> = {
  held: () => sql`(${records.status} = 'awarded' AND (${records.expiresAt} IS NULL OR ${records.expiresAt} >= ${nowMs()}))`,
  lapsed: () => sql`(${records.status} = 'awarded' AND ${records.expiresAt} < ${nowMs()})`,
  revoked: () => sql`${records.status} = 'revoked'`,
}

export default defineListSource(recordsList, {
  table: records,
  filters: {
    course: { column: 'courseId' },
    competency: { where: (value: string) => sql`${records.courseId} IN (SELECT i.course_id FROM training_route_items i JOIN training_competency_routes r ON r.id = i.route_id WHERE r.competency_id = ${value} AND r.status = 'active' AND i.course_id IS NOT NULL)` },
    standing: { where: (value: string) => STANDING[value]!() },
    within: { where: (value: string) => sql`(${records.expiresAt} >= ${nowMs()} AND ${records.expiresAt} < ${nowMs() + Number(value) * DAY})` },
  },
  sorts: {
    expires: { columns: ['expiresAt'], bounded: 10_000 }, // not-policy: the deepest a list pages
    awarded: { columns: ['awardedAt'], bounded: 10_000 }, // not-policy: the deepest a list pages
  },
  search: { person: false, course: false, standing: false, awarded: false, expires: false, through: false },
})
