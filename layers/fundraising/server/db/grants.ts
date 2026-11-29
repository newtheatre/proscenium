// Grant applications and the reports an award owes (part 2, Grant applications).
import { check, index, integer, text } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
export const GRANT_STATES = ['planned', 'drafting', 'submitted', 'awarded', 'declined', 'withdrawn', 'closed'] as const
export const REPORT_KINDS = ['interim', 'final', 'financial', 'other'] as const
export const REPORT_STATES = ['due', 'sent', 'waived'] as const

/** An application to a funder (part 3, GR1 to GR7): never public; an award is credited to its fund. */
export const grantApplications = defineTable('fundraising_grant_applications', {
  id: col.id(),
  title: col.internal(text('title').notNull()),
  funderCompanyId: col.internal(text('funder_company_id')),
  funderName: col.internal(text('funder_name').notNull()),
  contactName: col.personal(text('contact_name'), { erase: 'anonymise' }),
  contactEmail: col.email('contact_email', { erase: 'anonymise' }),
  fundId: col.ref('fundraising_funds'),
  productionId: col.internal(text('production_id')),
  leadId: col.account('lead_id', { role: 'actor', onMerge: 'alias' }),
  state: col.internal(text('state', { enum: GRANT_STATES }).notNull().default('planned')),
  deadlineAt: col.timestamp('deadline_at'),
  askedMinor: col.minor('asked_minor'),
  awardedMinor: col.minor('awarded_minor'),
  receivedMinor: col.minor('received_minor').notNull().default(0),
  currency: col.currency('currency').notNull(),
  submittedOn: col.localDate('submitted_on'),
  decidedOn: col.localDate('decided_on'),
  conditions: col.internal(text('conditions')),
  // GR3 and closing short: why it stopped, and whether the funder was told of a withdrawal.
  reason: col.freeText(text('reason')),
  funderTold: col.internal(integer('funder_told', { mode: 'boolean' }).notNull().default(false)),
  endedOn: col.localDate('ended_on'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gga',
  realm: 'operational',
  subject: { email: 'contact_email' },
  retention: 'fundraising.retention.grants',
  extra: t => [
    index('fundraising_grant_applications_state').on(t.state),
    index('fundraising_grant_applications_production').on(t.productionId),
    index('fundraising_grant_applications_email').on(t.contactEmail),
    check('fundraising_grant_applications_state', sql`${t.state} IN (${inList(GRANT_STATES)})`),
    check('fundraising_grant_applications_title', sql`length(${t.title}) BETWEEN 1 AND 120 AND length(${t.funderName}) BETWEEN 1 AND 120`),
    check('fundraising_grant_applications_asked', sql`${t.state} IN ('planned', 'drafting', 'withdrawn') OR (${t.askedMinor} IS NOT NULL AND ${t.submittedOn} IS NOT NULL)`),
    check('fundraising_grant_applications_awarded', sql`${t.state} NOT IN ('awarded', 'closed') OR (${t.awardedMinor} IS NOT NULL AND ${t.decidedOn} IS NOT NULL)`),
    check('fundraising_grant_applications_amounts', sql`coalesce(${t.askedMinor}, 0) >= 0 AND coalesce(${t.awardedMinor}, 0) >= 0 AND ${t.receivedMinor} >= 0`),
    check('fundraising_grant_applications_conditions', sql`${t.conditions} IS NULL OR length(${t.conditions}) <= 2000`),
  ],
})

/** A report a funder asked for on an award (GR6): due, then sent or waived. */
export const grantReports = defineTable('fundraising_grant_reports', {
  id: col.id(),
  applicationId: col.ref('fundraising_grant_applications'),
  kind: col.internal(text('kind', { enum: REPORT_KINDS }).notNull()),
  dueOn: col.localDate('due_on').notNull(),
  state: col.internal(text('state', { enum: REPORT_STATES }).notNull().default('due')),
  sentOn: col.localDate('sent_on'),
  sentBy: col.account('sent_by_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  note: col.internal(text('note')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ggr',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('fundraising_grant_reports_application').on(t.applicationId),
    index('fundraising_grant_reports_due').on(t.state, t.dueOn),
    check('fundraising_grant_reports_kind', sql`${t.kind} IN (${inList(REPORT_KINDS)})`),
    check('fundraising_grant_reports_state', sql`${t.state} IN (${inList(REPORT_STATES)})`),
    check('fundraising_grant_reports_sent', sql`${t.state} <> 'sent' OR ${t.sentOn} IS NOT NULL`),
    check('fundraising_grant_reports_note', sql`${t.note} IS NULL OR length(${t.note}) <= 500`),
  ],
})
