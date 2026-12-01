// Reports keeps no figures of its own. A saved report is a question; a run is one working-out of a
// question, kept as files (the CSV and the page's JSON) until reports.runs.keep-for passes.
import { integer, text, check, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'

export const DEFINITION_KINDS = ['figures', 'people'] as const
export const DEFINITION_STATES = ['active', 'archived'] as const
export const RUN_STATES = ['queued', 'running', 'done', 'failed', 'expired', 'stale'] as const
export const SCHEDULE_STATES = ['active', 'paused', 'ended'] as const
export const PAUSE_REASONS = ['by-person', 'owner-lost-ability', 'failed-three-times', 'report-archived', 'no-recipients'] as const
const SCHEDULE_CADENCES = ['weekly', 'monthly', 'season-end', 'committee-year-end'] as const
const SCHEDULE_PERIODS = ['scope', 'last-week', 'last-month', 'committee-year', 'last-committee-year'] as const

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))

/** A saved report: figures and formulas, a breakdown, a scope kind and a period rule (B1 to B7). */
export const definitions = defineTable('reports_definitions', {
  id: col.id(),
  name: col.internal(text('name').notNull()),
  description: col.internal(text('description')),
  kind: col.internal(text('kind', { enum: DEFINITION_KINDS }).notNull().default('figures')),
  basedOn: col.internal(text('based_on')),
  columns: col.internal(text('columns', { mode: 'json' }).notNull()),
  rowsBy: col.internal(text('rows_by')),
  acrossBy: col.internal(text('across_by')),
  filters: col.internal(text('filters', { mode: 'json' })),
  scopeKind: col.internal(text('scope_kind').notNull()),
  scopeId: col.internal(text('scope_id')),
  periodRule: col.internal(text('period_rule').notNull()),
  chart: col.internal(text('chart')),
  shareRole: col.internal(text('share_role')),
  madeBy: col.account('made_by', { role: 'actor' }),
  state: col.internal(text('state', { enum: DEFINITION_STATES }).notNull().default('active')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rpd',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('reports_definitions_state').on(t.state, t.name),
    check('reports_definitions_kind', sql`${t.kind} IN (${inList(DEFINITION_KINDS)})`),
    check('reports_definitions_state_values', sql`${t.state} IN (${inList(DEFINITION_STATES)})`),
    check('reports_definitions_name', sql`length(${t.name}) BETWEEN 1 AND 80`),
  ],
})

/**
 * One working-out of a report (rules R1 to R8). Its question is stored when it is queued, so a later
 * change to the report never changes a copy. The state moves once each way by a conditional write.
 */
export const runs = defineTable('reports_runs', {
  id: col.id(),
  definitionId: col.ref('reports_definitions', { nullable: true }),
  reportKey: col.internal(text('report_key')),
  scheduleId: col.ref('reports_schedules', { nullable: true }),
  question: col.internal(text('question', { mode: 'json' }).notNull()),
  requestedBy: col.account('requested_by', { role: 'actor' }),
  state: col.internal(text('state', { enum: RUN_STATES }).notNull().default('queued')),
  rowsCount: col.internal(integer('rows_count')),
  unavailable: col.internal(text('unavailable', { mode: 'json' }).notNull().default(sql`'[]'`)),
  headline: col.internal(text('headline', { mode: 'json' })),
  // Plain ids, not references: the files sweep deletes a copy's files when they expire.
  fileId: col.internal(text('file_id')),
  dataFileId: col.internal(text('data_file_id')),
  failure: col.internal(text('failure')),
  startedAt: col.timestamp('started_at'),
  finishedAt: col.timestamp('finished_at'),
  createdAt: col.createdAt(),
}, {
  id: 'rpr',
  realm: 'operational',
  subject: 'none',
  retention: 'reports.runs.keep-for',
  extra: t => [
    index('reports_runs_requested').on(t.requestedBy, t.createdAt),
    index('reports_runs_state').on(t.state, t.finishedAt),
    check('reports_runs_state_values', sql`${t.state} IN (${inList(RUN_STATES)})`),
    check('reports_runs_one_report', sql`(${t.definitionId} IS NULL) <> (${t.reportKey} IS NULL)`),
    check('reports_runs_rows', sql`${t.rowsCount} IS NULL OR ${t.rowsCount} >= 0`),
  ],
})

/** When a report runs itself and for whom (rules S1 to S8). `next_due_at` is the one claim on a slot. */
export const schedules = defineTable('reports_schedules', {
  id: col.id(),
  definitionId: col.ref('reports_definitions', { nullable: true }),
  reportKey: col.internal(text('report_key')),
  scopeId: col.internal(text('scope_id')),
  cadence: col.internal(text('cadence', { enum: SCHEDULE_CADENCES }).notNull()),
  onDay: col.internal(integer('on_day')),
  sendAt: col.internal(text('send_at').notNull()),
  periodRule: col.internal(text('period_rule', { enum: SCHEDULE_PERIODS }).notNull()),
  nextDueAt: col.timestamp('next_due_at'),
  ownerId: col.account('owner_id', { role: 'actor' }),
  state: col.internal(text('state', { enum: SCHEDULE_STATES }).notNull().default('active')),
  pausedReason: col.internal(text('paused_reason', { enum: PAUSE_REASONS })),
  failures: col.internal(integer('failures').notNull().default(0)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rpsh',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('reports_schedules_due').on(t.state, t.nextDueAt),
    index('reports_schedules_owner').on(t.ownerId, t.state),
    check('reports_schedules_one_report', sql`(${t.definitionId} IS NULL) <> (${t.reportKey} IS NULL)`),
    check('reports_schedules_cadence', sql`${t.cadence} IN (${inList(SCHEDULE_CADENCES)})`),
    check('reports_schedules_period', sql`${t.periodRule} IN (${inList(SCHEDULE_PERIODS)})`),
    check('reports_schedules_state_values', sql`${t.state} IN (${inList(SCHEDULE_STATES)})`),
    check('reports_schedules_paused', sql`${t.pausedReason} IS NULL OR ${t.pausedReason} IN (${inList(PAUSE_REASONS)})`),
    check('reports_schedules_day', sql`(${t.cadence} = 'weekly' AND ${t.onDay} BETWEEN 1 AND 7) OR (${t.cadence} = 'monthly' AND ${t.onDay} BETWEEN 1 AND 28) OR (${t.cadence} IN ('season-end', 'committee-year-end') AND ${t.onDay} IS NULL)`),
    check('reports_schedules_send_at', sql`${t.sendAt} GLOB '[0-2][0-9]:[0-5][0-9]'`),
    check('reports_schedules_failures', sql`${t.failures} >= 0`),
  ],
})

/** The people a schedule sends to. A merge may leave one person on a schedule twice, so every read groups them (REP-28). */
export const scheduleRecipients = defineTable('reports_schedule_recipients', {
  scheduleId: col.ref('reports_schedules'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'move', reason: 'A schedule sends to the person once, whichever account named them' }),
  skippedAt: col.timestamp('skipped_at'),
}, {
  realm: 'operational',
  subject: 'account_id',
  onErasure: 'delete-row',
  extra: t => [
    index('reports_schedule_recipients_schedule').on(t.scheduleId, t.accountId),
    index('reports_schedule_recipients_account').on(t.accountId),
  ],
})

/** One person's figure in one copy of a people report (rules P5 to P7): an account id, never a name. */
export const personRows = defineTable('reports_person_rows', {
  id: col.id(),
  runId: col.ref('reports_runs'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'move', reason: 'A copy counts each person once; the run is marked stale' }),
  measure: col.internal(text('measure').notNull()),
  breakdownValue: col.internal(text('breakdown_value')),
  value: col.personal(integer('value').notNull()),
}, {
  id: 'rpe',
  realm: 'operational',
  subject: 'account_id',
  retention: 'reports.people.keep-for',
  onErasure: 'delete-row',
  extra: t => [
    index('reports_person_rows_run').on(t.runId, t.accountId),
    index('reports_person_rows_account').on(t.accountId),
    check('reports_person_rows_value', sql`${t.value} >= 0`),
  ],
})

/** A report pinned to a committee post (REP-26, rule D5): its handover pack runs it for the post's year. */
export const pins = defineTable('reports_pins', {
  id: col.id(),
  definitionId: col.ref('reports_definitions', { nullable: true }),
  reportKey: col.internal(text('report_key')),
  // A governance.post id, checked through core.record-resolver: Reports never reads Governance's tables.
  postId: col.internal(text('post_id').notNull()),
  sort: col.internal(integer('sort').notNull().default(0)),
  pinnedBy: col.account('pinned_by', { role: 'actor' }),
  createdAt: col.createdAt(),
}, {
  id: 'rpp',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('reports_pins_saved').on(t.postId, t.definitionId).where(sql`definition_id IS NOT NULL`),
    uniqueIndex('reports_pins_ready_made').on(t.postId, t.reportKey).where(sql`report_key IS NOT NULL`),
    index('reports_pins_definition').on(t.definitionId),
    check('reports_pins_one_report', sql`(${t.definitionId} IS NULL) <> (${t.reportKey} IS NULL)`),
  ],
})

export const tables = { definitions, runs, schedules, scheduleRecipients, personRows, pins }
