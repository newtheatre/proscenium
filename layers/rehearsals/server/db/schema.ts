// Rehearsals (third round, spec 5), part 2: a production's schedule and script units, its calls with
// their running order and the people called, each issue of a call sheet, and rehearsal reports. A
// call finds its room booking through Spaces' origin and its people through Productions' team.
import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { ATTENDANCE, CALLED_THROUGH, CALL_STATES, REPORT_STATES, RESPONSES, ROOM_LOST_REASONS, ROOM_STATES, SCHEDULE_STATES, TEAM_SEES, UNIT_STATES } from '../../shared/states'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
const HHMM = (c: unknown) => sql`${c} IS NULL OR ${c} GLOB '[0-2][0-9]:[0-5][0-9]'`
const within = (c: unknown, n: number) => sql`${c} IS NULL OR length(${c}) <= ${sql.raw(String(n))}`

export const schedules = defineTable('rehearsals_schedules', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  firstDate: col.localDate('first_date').notNull(),
  lastDate: col.localDate('last_date').notNull(),
  defaultBookableId: col.ref('spaces_bookables', { nullable: true }),
  defaultPlace: col.internal(text('default_place')),
  defaultStart: col.internal(text('default_start')),
  defaultLengthMinutes: col.internal(integer('default_length_minutes')),
  teamSees: col.internal(text('team_sees', { enum: TEAM_SEES })),
  nextSheetNumber: col.internal(integer('next_sheet_number').notNull().default(1)),
  state: col.internal(text('state', { enum: SCHEDULE_STATES }).notNull().default('active')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rhsd',
  realm: 'members',
  subject: 'none',
  extra: t => [
    uniqueIndex('rehearsals_schedules_production').on(t.productionId),
    check('rehearsals_schedules_period', sql`${t.lastDate} >= ${t.firstDate}`),
    check('rehearsals_schedules_place', within(t.defaultPlace, 200)), // not-policy: part 2's bound
    check('rehearsals_schedules_start', HHMM(t.defaultStart)),
    check('rehearsals_schedules_length', sql`${t.defaultLengthMinutes} IS NULL OR ${t.defaultLengthMinutes} > 0`),
    check('rehearsals_schedules_team_sees', sql`${t.teamSees} IS NULL OR ${t.teamSees} IN (${inList(TEAM_SEES)})`),
    check('rehearsals_schedules_state', sql`${t.state} IN (${inList(SCHEDULE_STATES)})`),
  ],
})

export const units = defineTable('rehearsals_units', {
  id: col.id(),
  scheduleId: col.ref('rehearsals_schedules'),
  label: col.internal(text('label').notNull()),
  name: col.internal(text('name')),
  groupLabel: col.internal(text('group_label')),
  pages: col.internal(text('pages')),
  minutes: col.internal(integer('minutes')),
  sort: col.internal(integer('sort').notNull().default(0)),
  state: col.internal(text('state', { enum: UNIT_STATES }).notNull().default('active')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rhun',
  realm: 'members',
  subject: 'none',
  extra: t => [
    uniqueIndex('rehearsals_units_label').on(t.scheduleId, sql`lower(${t.label})`),
    check('rehearsals_units_label_length', sql`length(${t.label}) BETWEEN 1 AND 40`), // not-policy: part 2's bound
    check('rehearsals_units_name', within(t.name, 120)), // not-policy: part 2's bound
    check('rehearsals_units_group', within(t.groupLabel, 40)), // not-policy: part 2's bound
    check('rehearsals_units_pages', within(t.pages, 20)), // not-policy: part 2's bound
    check('rehearsals_units_minutes', sql`${t.minutes} IS NULL OR ${t.minutes} > 0`),
    check('rehearsals_units_state', sql`${t.state} IN (${inList(UNIT_STATES)})`),
  ],
})

export const unitPeople = defineTable('rehearsals_unit_people', {
  unitId: col.ref('rehearsals_units'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  part: col.internal(text('part')),
  createdAt: col.createdAt(),
}, {
  realm: 'members',
  subject: 'account_id',
  onErasure: 'delete-row',
  extra: t => [
    primaryKey({ columns: [t.unitId, t.accountId] }),
    index('rehearsals_unit_people_account').on(t.accountId),
    check('rehearsals_unit_people_part', within(t.part, 60)), // not-policy: part 2's bound
  ],
})

export const callKindPurposes = defineTable('rehearsals_kind_purposes', {
  // A call kind the theatre pointed at another Spaces purpose than its starting one (part 6, C1).
  termId: col.ref('core_terms'),
  purposeSlug: col.internal(text('purpose_slug').notNull()),
  updatedAt: col.updatedAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [primaryKey({ columns: [t.termId] })],
})

export const sheets = defineTable('rehearsals_sheets', {
  id: col.id(),
  scheduleId: col.ref('rehearsals_schedules'),
  number: col.internal(integer('number').notNull()),
  coversFrom: col.localDate('covers_from').notNull(),
  coversTo: col.localDate('covers_to').notNull(),
  message: col.freeText(text('message')),
  issuedBy: col.account('issued_by', { role: 'actor', onMerge: 'alias' }),
  issuedAt: col.timestamp('issued_at').notNull(),
  callsPublished: col.internal(integer('calls_published').notNull()),
  peopleTold: col.internal(integer('people_told').notNull()),
  createdAt: col.createdAt(),
}, {
  id: 'rhsh',
  realm: 'members',
  // The kit refuses free text on a table no one is the subject of; the issuer is, and erasure redacts it.
  subject: 'issued_by',
  appendOnly: true,
  extra: t => [
    uniqueIndex('rehearsals_sheets_number').on(t.scheduleId, t.number),
    check('rehearsals_sheets_covers', sql`${t.coversTo} >= ${t.coversFrom}`),
    check('rehearsals_sheets_message', within(t.message, 1000)), // not-policy: part 2's bound
  ],
})

export const calls = defineTable('rehearsals_calls', {
  id: col.id(),
  scheduleId: col.ref('rehearsals_schedules'),
  productionId: col.ref('core_productions'),
  kindTermId: col.ref('core_terms'),
  title: col.internal(text('title')),
  startsAt: col.timestamp('starts_at').notNull(),
  endsAt: col.timestamp('ends_at').notNull(),
  bookableId: col.ref('spaces_bookables', { nullable: true }),
  place: col.internal(text('place')),
  roomState: col.internal(text('room_state', { enum: ROOM_STATES }).notNull().default('none')),
  roomLostReason: col.internal(text('room_lost_reason', { enum: ROOM_LOST_REASONS })),
  state: col.internal(text('state', { enum: CALL_STATES }).notNull()),
  version: col.internal(integer('version').notNull().default(0)),
  sheetId: col.ref('rehearsals_sheets', { nullable: true }),
  notes: col.freeText(text('notes')),
  privateNotes: col.freeText(text('private_notes')),
  attendanceTaken: col.internal(integer('attendance_taken', { mode: 'boolean' }).notNull().default(false)),
  cancelNote: col.freeText(text('cancel_note')),
  publishedAt: col.timestamp('published_at'),
  cancelledAt: col.timestamp('cancelled_at'),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rhcl',
  realm: 'members',
  // As for sheets: the maker reaches the notes, which erasure redacts.
  subject: 'created_by',
  extra: t => [
    index('rehearsals_calls_production').on(t.productionId, t.startsAt),
    index('rehearsals_calls_sweep').on(t.state, t.startsAt),
    index('rehearsals_calls_bookable').on(t.bookableId, t.startsAt),
    index('rehearsals_calls_schedule').on(t.scheduleId, t.state),
    check('rehearsals_calls_times', sql`${t.endsAt} > ${t.startsAt} AND ${t.endsAt} - ${t.startsAt} <= 57600000`), // not-policy: rule C2's sixteen hours
    check('rehearsals_calls_where', sql`(${t.bookableId} IS NULL) != (${t.place} IS NULL)`),
    check('rehearsals_calls_room', sql`${t.roomState} IN (${inList(ROOM_STATES)}) AND (${t.bookableId} IS NOT NULL OR ${t.roomState} = 'none')`),
    check('rehearsals_calls_lost', sql`(${t.roomState} = 'lost') = (${t.roomLostReason} IS NOT NULL) AND (${t.roomLostReason} IS NULL OR ${t.roomLostReason} IN (${inList(ROOM_LOST_REASONS)}))`),
    check('rehearsals_calls_state', sql`${t.state} IN (${inList(CALL_STATES)})`),
    check('rehearsals_calls_title', within(t.title, 120)), // not-policy: part 2's bound
    check('rehearsals_calls_place', within(t.place, 200)), // not-policy: part 2's bound
    check('rehearsals_calls_notes', within(t.notes, 2000)), // not-policy: part 2's bound
    check('rehearsals_calls_private_notes', within(t.privateNotes, 2000)), // not-policy: part 2's bound
    check('rehearsals_calls_cancel_note', within(t.cancelNote, 300)), // not-policy: part 2's bound
  ],
})

export const callUnits = defineTable('rehearsals_call_units', {
  callId: col.ref('rehearsals_calls'),
  unitId: col.ref('rehearsals_units'),
  sort: col.internal(integer('sort').notNull()),
  atLocal: col.internal(text('at_local')),
  createdAt: col.createdAt(),
}, {
  realm: 'members',
  subject: 'none',
  extra: t => [
    primaryKey({ columns: [t.callId, t.unitId] }),
    check('rehearsals_call_units_at', HHMM(t.atLocal)),
  ],
})

export const callPeople = defineTable('rehearsals_call_people', {
  id: col.id(),
  callId: col.ref('rehearsals_calls'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  source: col.internal(text('source', { enum: CALLED_THROUGH }).notNull()),
  fromAt: col.timestamp('from_at'),
  untilAt: col.timestamp('until_at'),
  response: col.internal(text('response', { enum: RESPONSES }).notNull().default('none')),
  responseNote: col.freeText(text('response_note')),
  respondedAt: col.timestamp('responded_at'),
  // Cleared, not anonymised: the placeholder would break the column's check.
  attendance: col.personal(text('attendance', { enum: ATTENDANCE }), { erase: 'clear' }),
  attendanceNote: col.freeText(text('attendance_note')),
  toldVersion: col.internal(integer('told_version').notNull().default(-1)),
  // The version a person was first told about, so a call changed only before they were added is not Changed to them (M1).
  firstToldVersion: col.internal(integer('first_told_version').notNull().default(0)),
  clash: col.internal(integer('clash', { mode: 'boolean' }).notNull().default(false)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rhcp',
  realm: 'members',
  subject: 'account_id',
  retention: 'rehearsals.attendance.keep-for',
  extra: t => [
    uniqueIndex('rehearsals_call_people_called').on(t.callId, t.accountId),
    index('rehearsals_call_people_account').on(t.accountId, t.callId),
    index('rehearsals_call_people_attendance').on(t.callId, t.attendance),
    check('rehearsals_call_people_source', sql`${t.source} IN (${inList(CALLED_THROUGH)})`),
    check('rehearsals_call_people_times', sql`${t.untilAt} IS NULL OR ${t.fromAt} IS NULL OR ${t.untilAt} > ${t.fromAt}`),
    check('rehearsals_call_people_response', sql`${t.response} IN (${inList(RESPONSES)})`),
    check('rehearsals_call_people_attendance', sql`${t.attendance} IS NULL OR ${t.attendance} IN (${inList(ATTENDANCE)})`),
    check('rehearsals_call_people_response_note', within(t.responseNote, 300)), // not-policy: part 2's bound
    check('rehearsals_call_people_attendance_note', within(t.attendanceNote, 200)), // not-policy: part 2's bound
  ],
})

export const reports = defineTable('rehearsals_reports', {
  id: col.id(),
  callId: col.ref('rehearsals_calls'),
  summary: col.freeText(text('summary')),
  writtenBy: col.account('written_by', { role: 'actor', onMerge: 'alias' }),
  state: col.internal(text('state', { enum: REPORT_STATES }).notNull().default('draft')),
  sentAt: col.timestamp('sent_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'rhrp',
  realm: 'members',
  subject: 'written_by',
  extra: t => [
    uniqueIndex('rehearsals_reports_call').on(t.callId),
    check('rehearsals_reports_summary', within(t.summary, 4000)), // not-policy: part 2's bound
    check('rehearsals_reports_state', sql`${t.state} IN (${inList(REPORT_STATES)})`),
  ],
})

export const reportNotes = defineTable('rehearsals_report_notes', {
  id: col.id(),
  reportId: col.ref('rehearsals_reports'),
  departmentTermId: col.ref('core_terms'),
  body: col.freeText(text('body').notNull()),
  isAction: col.internal(integer('is_action', { mode: 'boolean' }).notNull().default(false)),
  doneAt: col.timestamp('done_at'),
  doneBy: col.account('done_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  addedAfterSend: col.internal(integer('added_after_send', { mode: 'boolean' }).notNull().default(false)),
  createdAt: col.createdAt(),
}, {
  id: 'rhrn',
  realm: 'members',
  subject: { via: 'report_id' },
  extra: t => [
    index('rehearsals_report_notes_report').on(t.reportId),
    check('rehearsals_report_notes_body', sql`length(${t.body}) BETWEEN 1 AND 2000`), // not-policy: part 2's bound
    check('rehearsals_report_notes_done', sql`${t.doneAt} IS NULL OR ${t.isAction} = 1`),
  ],
})

export const tables = { schedules, units, unitPeople, callKindPurposes, sheets, calls, callUnits, callPeople, reports, reportNotes }
