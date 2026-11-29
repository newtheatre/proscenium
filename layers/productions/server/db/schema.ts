// Productions (third round, spec 4), part 2: the team. Positions are the theatre's list of jobs, each in
// a core.department term; a team member is one person in one position on one production, kept after
// they leave so the team's history stays. Tasks, rights and show reports add their tables with their stories.
import { integer, text, check, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { NOTE_KINDS, REPORT_STATES, REPORT_TIMING_KINDS, TIMING_SOURCES } from '../../shared/show-reports'

export const positions = defineTable('productions_positions', {
  id: col.id(),
  name: col.public(text('name').notNull()),
  departmentTermId: col.ref('core_terms'),
  lead: col.internal(integer('lead', { mode: 'boolean' }).notNull().default(false)),
  creditRole: col.public(text('credit_role')),
  creditSectionTermId: col.ref('core_terms', { nullable: true }),
  perCharacter: col.internal(integer('per_character', { mode: 'boolean' }).notNull().default(false)),
  // core.requirement refs a holder should meet (PD-42), such as training:<competency id>.
  requirements: col.internal(text('requirements', { mode: 'json' }).notNull().$type<string[]>().default(sql`'[]'`)),
  sort: col.internal(integer('sort').notNull().default(0)),
  // The seed's key, so switching the module on again adds nothing twice.
  seedKey: col.internal(text('seed_key')),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ppos',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_positions_name').on(t.name).where(sql`archived_at IS NULL`),
    uniqueIndex('productions_positions_seed').on(t.seedKey),
    check('productions_positions_name_length', sql`length(${t.name}) BETWEEN 1 AND 60`),
    check('productions_positions_credit_role', sql`${t.creditRole} IS NULL OR length(${t.creditRole}) BETWEEN 1 AND 120`),
    check('productions_positions_requirements', sql`json_array_length(${t.requirements}) <= 5`),
  ],
})

export const teamMembers = defineTable('productions_team_members', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  positionId: col.ref('productions_positions'),
  characterName: col.public(text('character_name')),
  joinedOn: col.localDate('joined_on').notNull(),
  leftOn: col.localDate('left_on'),
  // Not a reference: core may delete the credit, and the team row must survive it (PD-09 re-creates it).
  creditId: col.internal(text('credit_id')),
  shareContact: col.internal(integer('share_contact', { mode: 'boolean' }).notNull().default(false)),
  addedBy: col.account('added_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'ptm',
  realm: 'members',
  subject: 'account_id',
  extra: t => [
    uniqueIndex('productions_team_members_current').on(t.productionId, t.accountId, t.positionId).where(sql`left_on IS NULL`),
    index('productions_team_members_account').on(t.accountId, t.leftOn),
    index('productions_team_members_production').on(t.productionId),
    check('productions_team_members_character', sql`${t.characterName} IS NULL OR length(${t.characterName}) BETWEEN 1 AND 120`),
    check('productions_team_members_left', sql`${t.leftOn} IS NULL OR ${t.leftOn} >= ${t.joinedOn}`),
  ],
})

const KINDS = sql`'own', 'visiting', 'hire', 'event'`
const ANCHORS = sql`'created', 'first-performance', 'last-performance'`

export const templates = defineTable('productions_templates', {
  id: col.id(),
  name: col.internal(text('name').notNull()),
  description: col.internal(text('description')),
  // Applied by itself to a new production of this kind (PD-12).
  defaultForKind: col.internal(text('default_for_kind')),
  seedKey: col.internal(text('seed_key')),
  archivedAt: col.timestamp('archived_at'),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ptpl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_templates_default').on(t.defaultForKind).where(sql`default_for_kind IS NOT NULL AND archived_at IS NULL`),
    uniqueIndex('productions_templates_seed').on(t.seedKey),
    check('productions_templates_name', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('productions_templates_description', sql`${t.description} IS NULL OR length(${t.description}) <= 500`),
    check('productions_templates_kind', sql`${t.defaultForKind} IS NULL OR ${t.defaultForKind} IN (${KINDS})`),
  ],
})

export const templateItems = defineTable('productions_template_items', {
  id: col.id(),
  templateId: col.ref('productions_templates'),
  kind: col.internal(text('kind').notNull()),
  title: col.internal(text('title').notNull()),
  detail: col.internal(text('detail')),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  ownerPositionId: col.ref('productions_positions', { nullable: true }),
  anchor: col.internal(text('anchor').notNull()),
  offsetDays: col.internal(integer('offset_days').notNull().default(0)),
  closesWhen: col.internal(text('closes_when')),
  sort: col.internal(integer('sort').notNull().default(0)),
}, {
  id: 'ptpi',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('productions_template_items_template').on(t.templateId, t.sort),
    check('productions_template_items_kind', sql`${t.kind} IN ('task', 'milestone')`),
    check('productions_template_items_title', sql`length(${t.title}) BETWEEN 1 AND 120`),
    check('productions_template_items_detail', sql`${t.detail} IS NULL OR length(${t.detail}) <= 1000`),
    check('productions_template_items_anchor', sql`${t.anchor} IN (${ANCHORS})`),
    check('productions_template_items_offset', sql`${t.offsetDays} BETWEEN -365 AND 365`),
  ],
})

export const tasks = defineTable('productions_tasks', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  templateItemId: col.ref('productions_template_items', { nullable: true }),
  kind: col.internal(text('kind').notNull()),
  title: col.internal(text('title').notNull()),
  detail: col.freeText(text('detail')),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  ownerPositionId: col.ref('productions_positions', { nullable: true }),
  ownerAccountId: col.account('owner_account_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  dueOn: col.localDate('due_on'),
  duePinned: col.internal(integer('due_pinned', { mode: 'boolean' }).notNull().default(false)),
  state: col.internal(text('state').notNull().default('open')),
  closesWhen: col.internal(text('closes_when')),
  closedByRule: col.internal(integer('closed_by_rule', { mode: 'boolean' }).notNull().default(false)),
  // The licence, call or document that closed it, so its going away reopens the right task.
  ruleSourceId: col.internal(text('rule_source_id')),
  // The show report note an action came from (PD-31).
  fromNoteId: col.ref('productions_report_notes', { nullable: true }),
  doneAt: col.timestamp('done_at'),
  doneBy: col.account('done_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  notNeededReason: col.freeText(text('not_needed_reason')),
  sort: col.internal(integer('sort').notNull().default(0)),
  // Whoever wrote the task's words: the subject, so erasing them redacts what they wrote.
  createdBy: col.account('created_by', { role: 'subject', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'ptsk',
  realm: 'operational',
  subject: { account: 'created_by', unlinked: 'staff' },
  extra: t => [
    index('productions_tasks_production').on(t.productionId, t.state, t.dueOn),
    index('productions_tasks_owner').on(t.ownerAccountId, t.state),
    uniqueIndex('productions_tasks_from_item').on(t.productionId, t.templateItemId),
    check('productions_tasks_kind', sql`${t.kind} IN ('task', 'milestone')`),
    check('productions_tasks_title', sql`length(${t.title}) BETWEEN 1 AND 120`),
    check('productions_tasks_detail', sql`${t.detail} IS NULL OR length(${t.detail}) <= 2000`),
    check('productions_tasks_state', sql`${t.state} IN ('open', 'done', 'not-needed')`),
    check('productions_tasks_done', sql`(${t.state} = 'done') = (${t.doneAt} IS NOT NULL)`),
    check('productions_tasks_not_needed', sql`(${t.state} = 'not-needed') = (${t.notNeededReason} IS NOT NULL)`),
    check('productions_tasks_reason', sql`${t.notNeededReason} IS NULL OR length(${t.notNeededReason}) BETWEEN 1 AND 200`),
    check('productions_tasks_one_owner', sql`${t.ownerPositionId} IS NULL OR ${t.ownerAccountId} IS NULL`),
  ],
})

const LICENCE_STATES = sql`'to-apply', 'applied', 'granted', 'refused', 'withdrawn', 'not-needed', 'held-by-company'`

export const rightsHolders = defineTable('productions_rights_holders', {
  id: col.id(),
  name: col.public(text('name').notNull()),
  website: col.internal(text('website')),
  // Usually a shared licensing address, but it may be a person's, so it is kept as one.
  licensingEmail: col.email('licensing_email', { erase: 'clear' }),
  note: col.freeText(text('note')),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'prh',
  realm: 'operational',
  subject: { email: 'licensing_email' },
  extra: t => [
    uniqueIndex('productions_rights_holders_name').on(t.name).where(sql`archived_at IS NULL`),
    check('productions_rights_holders_name_length', sql`length(${t.name}) BETWEEN 1 AND 120`),
    check('productions_rights_holders_website', sql`${t.website} IS NULL OR ${t.website} LIKE 'https://%'`),
    check('productions_rights_holders_note', sql`${t.note} IS NULL OR length(${t.note}) <= 1000`),
  ],
})

export const licences = defineTable('productions_licences', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  workTitle: col.public(text('work_title').notNull()),
  authors: col.public(text('authors')),
  kind: col.internal(text('kind').notNull()),
  rightsHolderId: col.ref('productions_rights_holders', { nullable: true }),
  state: col.internal(text('state').notNull().default('to-apply')),
  notNeededReason: col.internal(text('not_needed_reason')),
  appliedOn: col.localDate('applied_on'),
  decidedOn: col.localDate('decided_on'),
  reference: col.internal(text('reference')),
  performancesLicensed: col.internal(integer('performances_licensed')),
  licensedFrom: col.localDate('licensed_from'),
  licensedTo: col.localDate('licensed_to'),
  capacityLimit: col.internal(integer('capacity_limit')),
  restrictions: col.internal(text('restrictions')),
  billingWording: col.public(text('billing_wording')),
  billingNote: col.internal(text('billing_note')),
  recording: col.internal(text('recording').notNull().default('no')),
  feeBasis: col.internal(text('fee_basis').notNull().default('none')),
  flatMinor: col.minor('flat_minor'),
  royaltyBp: col.internal(integer('royalty_bp')),
  minimumMinor: col.minor('minimum_minor'),
  royaltyMeasure: col.internal(text('royalty_measure')),
  currency: col.currency('currency').notNull(),
  returnDueOn: col.localDate('return_due_on'),
  // A typed due date stays put when the performances move.
  returnDuePinned: col.internal(integer('return_due_pinned', { mode: 'boolean' }).notNull().default(false)),
  returnSentOn: col.localDate('return_sent_on'),
  returnSnapshot: col.internal(text('return_snapshot', { mode: 'json' })),
  sort: col.internal(integer('sort').notNull().default(0)),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'plic',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('productions_licences_production').on(t.productionId, t.sort),
    index('productions_licences_holder').on(t.rightsHolderId),
    index('productions_licences_return').on(t.returnSentOn, t.returnDueOn),
    check('productions_licences_title', sql`length(${t.workTitle}) BETWEEN 1 AND 200`),
    check('productions_licences_authors', sql`${t.authors} IS NULL OR length(${t.authors}) <= 200`),
    check('productions_licences_kind', sql`${t.kind} IN ('performance', 'music', 'materials-only', 'other')`),
    check('productions_licences_state', sql`${t.state} IN (${LICENCE_STATES})`),
    check('productions_licences_not_needed', sql`(${t.state} = 'not-needed') = (${t.notNeededReason} IS NOT NULL)`),
    check('productions_licences_reason', sql`${t.notNeededReason} IS NULL OR ${t.notNeededReason} IN ('public-domain', 'original-work', 'devised', 'other')`),
    check('productions_licences_applied', sql`${t.state} NOT IN ('applied', 'granted', 'refused') OR ${t.appliedOn} IS NOT NULL`),
    check('productions_licences_decided', sql`${t.state} NOT IN ('granted', 'refused') OR ${t.decidedOn} IS NOT NULL`),
    check('productions_licences_reference', sql`${t.reference} IS NULL OR length(${t.reference}) <= 60`),
    check('productions_licences_performances', sql`${t.performancesLicensed} IS NULL OR ${t.performancesLicensed} >= 1`),
    check('productions_licences_dates', sql`${t.licensedFrom} IS NULL OR ${t.licensedTo} IS NULL OR ${t.licensedTo} >= ${t.licensedFrom}`),
    check('productions_licences_capacity', sql`${t.capacityLimit} IS NULL OR ${t.capacityLimit} >= 1`),
    check('productions_licences_restrictions', sql`${t.restrictions} IS NULL OR length(${t.restrictions}) <= 2000`),
    check('productions_licences_billing', sql`${t.billingWording} IS NULL OR length(${t.billingWording}) <= 500`),
    check('productions_licences_billing_note', sql`${t.billingNote} IS NULL OR length(${t.billingNote}) <= 500`),
    check('productions_licences_recording', sql`${t.recording} IN ('no', 'archive-only', 'allowed')`),
    check('productions_licences_basis', sql`${t.feeBasis} IN ('none', 'flat', 'per-performance', 'royalty', 'royalty-with-minimum')`),
    check('productions_licences_flat', sql`${t.feeBasis} NOT IN ('flat', 'per-performance') OR ${t.state} <> 'granted' OR ${t.flatMinor} IS NOT NULL`),
    check('productions_licences_royalty', sql`${t.feeBasis} NOT IN ('royalty', 'royalty-with-minimum') OR ${t.state} <> 'granted' OR (${t.royaltyBp} IS NOT NULL AND ${t.royaltyMeasure} IS NOT NULL)`),
    check('productions_licences_minimum', sql`${t.feeBasis} <> 'royalty-with-minimum' OR ${t.state} <> 'granted' OR ${t.minimumMinor} IS NOT NULL`),
    check('productions_licences_money', sql`(${t.flatMinor} IS NULL OR ${t.flatMinor} >= 0) AND (${t.minimumMinor} IS NULL OR ${t.minimumMinor} >= 0)`),
    check('productions_licences_bp', sql`${t.royaltyBp} IS NULL OR ${t.royaltyBp} BETWEEN 1 AND 5000`),
    check('productions_licences_measure', sql`${t.royaltyMeasure} IS NULL OR ${t.royaltyMeasure} IN ('box-office.gross', 'box-office.net', 'box-office.net-of-vat')`),
    check('productions_licences_snapshot', sql`(${t.returnSnapshot} IS NULL) = (${t.returnSentOn} IS NULL)`),
  ],
})

export const licenceFees = defineTable('productions_licence_fees', {
  id: col.id(),
  licenceId: col.ref('productions_licences'),
  kind: col.internal(text('kind').notNull()),
  amountMinor: col.minor('amount_minor').notNull(),
  // A royalty is estimated until its return is sent.
  estimated: col.internal(integer('estimated', { mode: 'boolean' }).notNull().default(false)),
  dueOn: col.localDate('due_on').notNull(),
  // Typed by whoever pays it; the payment itself is Budgets'.
  settledOn: col.localDate('settled_on'),
  withdrawnAt: col.timestamp('withdrawn_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'plfe',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('productions_licence_fees_licence').on(t.licenceId, t.dueOn),
    check('productions_licence_fees_kind', sql`${t.kind} IN ('deposit', 'advance', 'flat', 'royalty', 'materials-hire', 'other')`),
    check('productions_licence_fees_amount', sql`${t.amountMinor} >= 0`),
  ],
})

export const licenceMaterials = defineTable('productions_licence_materials', {
  id: col.id(),
  licenceId: col.ref('productions_licences'),
  description: col.internal(text('description').notNull()),
  quantity: col.internal(integer('quantity').notNull().default(1)),
  receivedOn: col.localDate('received_on'),
  dueBackOn: col.localDate('due_back_on'),
  returnedOn: col.localDate('returned_on'),
  depositMinor: col.minor('deposit_minor'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'plmt',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('productions_licence_materials_licence').on(t.licenceId),
    index('productions_licence_materials_due').on(t.returnedOn, t.dueBackOn),
    check('productions_licence_materials_description', sql`length(${t.description}) BETWEEN 1 AND 120`),
    check('productions_licence_materials_quantity', sql`${t.quantity} >= 1`),
    check('productions_licence_materials_deposit', sql`${t.depositMinor} IS NULL OR ${t.depositMinor} >= 0`),
  ],
})

const list = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))

/** One stage manager's record of one performance (part 2). Fixed once submitted, but for distributed_at. */
export const showReports = defineTable('productions_show_reports', {
  id: col.id(),
  performanceId: col.ref('core_performances'),
  productionId: col.ref('core_productions'),
  state: col.internal(text('state', { enum: REPORT_STATES }).notNull().default('draft')),
  summary: col.internal(text('summary')),
  showStopped: col.internal(integer('show_stopped', { mode: 'boolean' }).notNull().default(false)),
  // Null when a Front of house timing started it.
  startedBy: col.account('started_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  submittedAt: col.timestamp('submitted_at'),
  submittedBy: col.account('submitted_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  snapshot: col.internal(text('snapshot', { mode: 'json' })),
  distributedAt: col.timestamp('distributed_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'pshr',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_show_reports_performance').on(t.performanceId),
    index('productions_show_reports_production').on(t.productionId, t.state),
    check('productions_show_reports_state', sql`${t.state} IN (${list(REPORT_STATES)})`),
    check('productions_show_reports_summary', sql`${t.summary} IS NULL OR length(${t.summary}) <= 2000`),
    check('productions_show_reports_submitted', sql`(${t.state} = 'submitted') = (${t.submittedAt} IS NOT NULL AND ${t.snapshot} IS NOT NULL)`),
  ],
})

/** A moment of the performance: typed, prefilled from Front of house, or from the show call (later). */
export const reportTimings = defineTable('productions_report_timings', {
  id: col.id(),
  reportId: col.ref('productions_show_reports'),
  kind: col.internal(text('kind', { enum: REPORT_TIMING_KINDS }).notNull()),
  act: col.internal(integer('act')),
  at: col.timestamp('at').notNull(),
  source: col.internal(text('source', { enum: TIMING_SOURCES }).notNull()),
  frontOfHouseTimingId: col.internal(text('front_of_house_timing_id')),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'prtm',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('productions_report_timings_once').on(t.reportId, t.kind, t.act).where(sql`${t.kind} NOT IN ('hold-start', 'hold-end')`),
    index('productions_report_timings_report').on(t.reportId, t.at),
    check('productions_report_timings_kind', sql`${t.kind} IN (${list(REPORT_TIMING_KINDS)})`),
    check('productions_report_timings_source', sql`${t.source} IN (${list(TIMING_SOURCES)})`),
    check('productions_report_timings_act', sql`(${t.kind} IN ('act-up', 'act-down')) = (${t.act} IS NOT NULL) AND (${t.act} IS NULL OR ${t.act} BETWEEN 1 AND 9)`),
  ],
})

/** Notes by department, about the show and never a person. A correction replaces a note before submit; after it, addenda. */
export const reportNotes = defineTable('productions_report_notes', {
  id: col.id(),
  reportId: col.ref('productions_show_reports'),
  kind: col.internal(text('kind', { enum: NOTE_KINDS }).notNull()),
  replacesId: col.ref('productions_report_notes', { nullable: true }),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  body: col.internal(text('body').notNull()),
  action: col.internal(integer('action', { mode: 'boolean' }).notNull().default(false)),
  authorId: col.account('author_id', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
}, {
  id: 'prnt',
  realm: 'operational',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('productions_report_notes_report').on(t.reportId, t.createdAt),
    check('productions_report_notes_kind', sql`${t.kind} IN (${list(NOTE_KINDS)})`),
    check('productions_report_notes_replaces', sql`(${t.kind} = 'correction') = (${t.replacesId} IS NOT NULL)`),
    check('productions_report_notes_body', sql`length(${t.body}) BETWEEN 1 AND 2000`),
  ],
})

export const tables = { positions, teamMembers, templates, templateItems, tasks, rightsHolders, licences, licenceFees, licenceMaterials, showReports, reportTimings, reportNotes }
