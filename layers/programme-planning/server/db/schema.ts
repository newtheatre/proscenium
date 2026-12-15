// Programme planning (spec part 2): the plan for one season, the entries that might be programmed,
// and the placements tying an entry to a core performance. A placement never copies a time: the
// performance's start, end and space are core's; a pencil holds its own, being nobody else's yet.
import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { ENTRY_KINDS, ENTRY_SHAPES, ENTRY_SOURCES, ENTRY_STATES, NEED_LEVELS, NOTICE_KINDS, PERSON_ROLES, PLAN_STATES, RIGHTS, WINDOW_KINDS, WITHDRAWN_REASONS } from '../../shared/plans'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
const clock = (c: unknown) => sql`(${c} GLOB '[0-2][0-9]:[0-5][0-9]' AND ${c} <= '24:00')`

/** One season's plan. `version` rises with every board write, so a stale write is refused (P8). */
export const plans = defineTable('programme_planning_plans', {
  id: col.id(),
  seasonId: col.ref('core_seasons'),
  state: col.internal(text('state', { enum: PLAN_STATES }).notNull().default('planning')),
  boardFrom: col.localDate('board_from').notNull(),
  boardTo: col.localDate('board_to').notNull(),
  dayStarts: col.internal(text('day_starts').notNull().default('09:00')),
  dayEnds: col.internal(text('day_ends').notNull().default('00:00')),
  callOpensAt: col.timestamp('call_opens_at'),
  callClosesAt: col.timestamp('call_closes_at'),
  publishProductions: col.internal(integer('publish_productions', { mode: 'boolean' }).notNull()),
  publishedAt: col.timestamp('published_at'),
  publishedBy: col.account('published_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  version: col.internal(integer('version').notNull().default(0)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'pppl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('programme_planning_plans_season').on(t.seasonId),
    check('programme_planning_plans_state', sql`${t.state} IN (${inList(PLAN_STATES)})`),
    check('programme_planning_plans_board', sql`${t.boardTo} >= ${t.boardFrom}`),
    check('programme_planning_plans_hours', sql`${clock(t.dayStarts)} AND ${clock(t.dayEnds)} AND (${t.dayEnds} > ${t.dayStarts} OR ${t.dayEnds} = '00:00')`),
    check('programme_planning_plans_call', sql`${t.callClosesAt} IS NULL OR ${t.callOpensAt} IS NULL OR ${t.callClosesAt} > ${t.callOpensAt}`),
  ],
})

/** One thing that might be programmed. It belongs to one plan for good (E1). */
export const entries = defineTable('programme_planning_entries', {
  id: col.id(),
  planId: col.ref('programme_planning_plans'),
  source: col.internal(text('source', { enum: ENTRY_SOURCES }).notNull()),
  sourceRef: col.internal(text('source_ref')),
  title: col.internal(text('title').notNull()),
  kind: col.internal(text('kind', { enum: ENTRY_KINDS }).notNull()),
  categoryTermId: col.ref('core_terms', { nullable: true }),
  state: col.internal(text('state', { enum: ENTRY_STATES }).notNull().default('candidate')),
  productionId: col.ref('core_productions', { nullable: true }),
  companyId: col.internal(text('company_id')),
  applicantAccountId: col.account('applicant_account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  minutes: col.internal(integer('minutes')),
  getInMinutes: col.internal(integer('get_in_minutes').notNull().default(0)),
  getOutMinutes: col.internal(integer('get_out_minutes').notNull().default(0)),
  performancesWanted: col.internal(integer('performances_wanted').notNull().default(1)),
  shape: col.internal(text('shape', { enum: ENTRY_SHAPES }).notNull().default('timed')),
  rightsStatus: col.internal(text('rights_status', { enum: RIGHTS }).notNull().default('unknown')),
  collectionIds: col.internal(text('collection_ids', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`)),
  staffNote: col.freeText(text('staff_note')),
  decidedAt: col.timestamp('decided_at'),
  withdrawnReason: col.internal(text('withdrawn_reason', { enum: WITHDRAWN_REASONS })),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ppen',
  realm: 'members',
  subject: { account: 'applicant_account_id', unlinked: 'staff' },
  extra: t => [
    index('programme_planning_entries_plan').on(t.planId, t.state),
    uniqueIndex('programme_planning_entries_production').on(t.productionId),
    uniqueIndex('programme_planning_entries_source_ref').on(t.sourceRef).where(sql`${t.sourceRef} IS NOT NULL AND ${t.state} IN ('candidate', 'accepted')`),
    check('programme_planning_entries_source', sql`${t.source} IN (${inList(ENTRY_SOURCES)})`),
    check('programme_planning_entries_kind', sql`${t.kind} IN (${inList(ENTRY_KINDS)})`),
    check('programme_planning_entries_state', sql`${t.state} IN (${inList(ENTRY_STATES)})`),
    check('programme_planning_entries_shape', sql`${t.shape} IN (${inList(ENTRY_SHAPES)})`),
    check('programme_planning_entries_rights', sql`${t.rightsStatus} IN (${inList(RIGHTS)})`),
    check('programme_planning_entries_withdrawn', sql`${t.withdrawnReason} IS NULL OR ${t.withdrawnReason} IN (${inList(WITHDRAWN_REASONS)})`),
    check('programme_planning_entries_title', sql`length(${t.title}) BETWEEN 1 AND 200`),
    check('programme_planning_entries_source_ref_length', sql`${t.sourceRef} IS NULL OR length(${t.sourceRef}) <= 80`),
    check('programme_planning_entries_minutes', sql`${t.minutes} IS NULL OR ${t.minutes} BETWEEN 1 AND 1440`),
    check('programme_planning_entries_get_in', sql`${t.getInMinutes} BETWEEN 0 AND 720 AND ${t.getOutMinutes} BETWEEN 0 AND 720`),
    check('programme_planning_entries_wanted', sql`${t.performancesWanted} BETWEEN 1 AND 60`),
    check('programme_planning_entries_note', sql`${t.staffNote} IS NULL OR length(${t.staffNote}) <= 2000`),
    check('programme_planning_entries_accepted', sql`(${t.state} = 'accepted') = (${t.productionId} IS NOT NULL) OR ${t.state} = 'withdrawn'`),
  ],
})

/** An entry placed on a core performance: one row per performance, or several sharing a host's line-up. */
export const placements = defineTable('programme_planning_placements', {
  performanceId: col.ref('core_performances'),
  entryId: col.ref('programme_planning_entries'),
  lineUpItemId: col.internal(text('line_up_item_id')),
  offeredSlotId: col.internal(text('offered_slot_id')),
  toldFingerprint: col.internal(text('told_fingerprint')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.performanceId, t.entryId] }),
    index('programme_planning_placements_entry').on(t.entryId),
    check('programme_planning_placements_fingerprint', sql`${t.toldFingerprint} IS NULL OR length(${t.toldFingerprint}) <= 64`),
  ],
})

/** A window offered in a call: a space, a run of operating days, a pattern of times and how many it takes (P4). */
export const offeredSlots = defineTable('programme_planning_offered_slots', {
  id: col.id(),
  planId: col.ref('programme_planning_plans'),
  label: col.public(text('label').notNull()),
  spaceId: col.ref('core_spaces'),
  firstDay: col.localDate('first_day').notNull(),
  lastDay: col.localDate('last_day').notNull(),
  pattern: col.internal(text('pattern', { mode: 'json' }).$type<{ days: number[], times: string[] }[]>().notNull()),
  takes: col.internal(integer('takes').notNull().default(1)),
  sort: col.internal(integer('sort').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ppsl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('programme_planning_offered_slots_label').on(t.planId, sql`lower(${t.label})`),
    check('programme_planning_offered_slots_label_length', sql`length(${t.label}) BETWEEN 1 AND 60`),
    check('programme_planning_offered_slots_days', sql`${t.lastDay} >= ${t.firstDay}`),
    check('programme_planning_offered_slots_takes', sql`${t.takes} BETWEEN 1 AND 20`),
  ],
})

/** A time an entry can, cannot or would rather do. No reason is kept: it would often be personal. */
export const entryWindows = defineTable('programme_planning_entry_windows', {
  id: col.id(),
  entryId: col.ref('programme_planning_entries'),
  kind: col.internal(text('kind', { enum: WINDOW_KINDS }).notNull()),
  startsAt: col.timestamp('starts_at').notNull(),
  endsAt: col.timestamp('ends_at').notNull(),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ppew',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('programme_planning_entry_windows_entry').on(t.entryId, t.startsAt),
    check('programme_planning_entry_windows_kind', sql`${t.kind} IN (${inList(WINDOW_KINDS)})`),
    check('programme_planning_entry_windows_times', sql`${t.endsAt} > ${t.startsAt}`),
  ],
})

/** What an entry needs of a space, from the tech-need vocabulary (W8). */
export const entryNeeds = defineTable('programme_planning_entry_needs', {
  entryId: col.ref('programme_planning_entries'),
  termId: col.ref('core_terms'),
  level: col.internal(text('level', { enum: NEED_LEVELS }).notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.entryId, t.termId] }),
    check('programme_planning_entry_needs_level', sql`${t.level} IN (${inList(NEED_LEVELS)})`),
  ],
})

/** An entry's people (N2, W7). A contact is told about its slots while `told`; erasing the person deletes the row. */
export const entryPeople = defineTable('programme_planning_entry_people', {
  entryId: col.ref('programme_planning_entries'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'handler' }),
  role: col.internal(text('role', { enum: PERSON_ROLES }).notNull()),
  told: col.internal(integer('told', { mode: 'boolean' }).notNull().default(true)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'members',
  onErasure: 'delete-row',
  extra: t => [
    primaryKey({ columns: [t.entryId, t.accountId] }),
    index('programme_planning_entry_people_account').on(t.accountId),
    check('programme_planning_entry_people_role', sql`${t.role} IN (${inList(PERSON_ROLES)})`),
  ],
})

/** What a company merge moved (Companies' G5), so its undo puts back exactly those entries. */
export const companyMoves = defineTable('programme_planning_company_moves', {
  mergeId: col.internal(text('merge_id').notNull()),
  entryId: col.ref('programme_planning_entries'),
  createdAt: col.createdAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [primaryKey({ columns: [t.mergeId, t.entryId] })],
})

/** An entry's choices among a call's offered slots, 1 being its first. */
export const slotChoices = defineTable('programme_planning_slot_choices', {
  entryId: col.ref('programme_planning_entries'),
  offeredSlotId: col.ref('programme_planning_offered_slots'),
  rank: col.internal(integer('rank').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.entryId, t.offeredSlotId] }),
    uniqueIndex('programme_planning_slot_choices_rank').on(t.entryId, t.rank),
    check('programme_planning_slot_choices_rank_range', sql`${t.rank} BETWEEN 1 AND 10`),
  ],
})

/** A space as the board sees it. A space with no row is on the board, in core's order, with the setting's changeover. */
export const spaceProfiles = defineTable('programme_planning_space_profiles', {
  spaceId: col.ref('core_spaces'),
  changeoverMinutes: col.internal(integer('changeover_minutes')),
  onBoard: col.internal(integer('on_board', { mode: 'boolean' }).notNull().default(true)),
  boardOrder: col.internal(integer('board_order').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  practice: 'copy',
  extra: t => [
    primaryKey({ columns: [t.spaceId] }),
    check('programme_planning_space_profiles_changeover', sql`${t.changeoverMinutes} IS NULL OR ${t.changeoverMinutes} BETWEEN 0 AND 720`),
  ],
})

/** What a space offers, from the tech-need vocabulary (W8). */
export const spaceFeatures = defineTable('programme_planning_space_features', {
  spaceId: col.ref('core_spaces'),
  termId: col.ref('core_terms'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  practice: 'copy',
  extra: t => [primaryKey({ columns: [t.spaceId, t.termId] })],
})

/** A tentative placement (P1, P2): its own space and times, since no performance exists yet. Options 2 and 3 are alternatives. */
export const pencils = defineTable('programme_planning_pencils', {
  id: col.id(),
  entryId: col.ref('programme_planning_entries'),
  spaceId: col.ref('core_spaces'),
  startsAt: col.timestamp('starts_at').notNull(),
  endsAt: col.timestamp('ends_at').notNull(),
  lineUpOf: col.ref('core_performances', { nullable: true }),
  offeredSlotId: col.ref('programme_planning_offered_slots', { nullable: true }),
  option: col.internal(integer('option').notNull().default(1)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'pppc',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('programme_planning_pencils_entry').on(t.entryId),
    index('programme_planning_pencils_space').on(t.spaceId, t.startsAt),
    check('programme_planning_pencils_times', sql`${t.endsAt} > ${t.startsAt}`),
    check('programme_planning_pencils_option', sql`${t.option} BETWEEN 1 AND 3`),
  ],
})

/** A soft warning a programmer weighed and accepted (W11). A later row with `withdrawn` takes it back. */
export const acknowledgements = defineTable('programme_planning_acknowledgements', {
  id: col.id(),
  planId: col.ref('programme_planning_plans'),
  warningKey: col.internal(text('warning_key').notNull()),
  withdrawn: col.internal(integer('withdrawn', { mode: 'boolean' }).notNull().default(false)),
  note: col.freeText(text('note')),
  by: col.account('by', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
}, {
  id: 'ppck',
  realm: 'operational',
  // The note is the writer's own words, so it goes with them on erasure.
  subject: 'by',
  appendOnly: true,
  extra: t => [
    index('programme_planning_acknowledgements_key').on(t.planId, t.warningKey),
    check('programme_planning_acknowledgements_key_length', sql`length(${t.warningKey}) BETWEEN 1 AND 120`),
    check('programme_planning_acknowledgements_note', sql`${t.note} IS NULL OR length(${t.note}) <= 300`),
  ],
})

/** One slot notice sent for one entry (N1 to N3). Who it went to is core's notification record. */
export const notices = defineTable('programme_planning_notices', {
  id: col.id(),
  entryId: col.ref('programme_planning_entries'),
  kind: col.internal(text('kind', { enum: NOTICE_KINDS }).notNull()),
  recipients: col.internal(integer('recipients').notNull()),
  fingerprint: col.internal(text('fingerprint').notNull()),
  sentBy: col.account('sent_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'ppnt',
  realm: 'members',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('programme_planning_notices_entry').on(t.entryId, t.createdAt),
    check('programme_planning_notices_kind', sql`${t.kind} IN (${inList(NOTICE_KINDS)})`),
    check('programme_planning_notices_fingerprint', sql`length(${t.fingerprint}) <= 64`),
  ],
})

export const tables = { plans, entries, placements, offeredSlots, entryWindows, entryNeeds, entryPeople, companyMoves, slotChoices, spaceProfiles, spaceFeatures, pencils, acknowledgements, notices }
