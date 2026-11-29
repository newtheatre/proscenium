import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { ACTION_LIMITS, ACTION_STATES, ATTENDANCE, MEETING_KINDS, MEETING_LIMITS, MEETING_STATES, STANDARD_ITEMS } from '../../shared/governance'
import { DAY, inList } from './checks'

// Meetings (GV-23): minutes are a register document on the meeting, not a table here. Guests with no
// account are names in the minutes, not attendance rows.
export const meetings = defineTable('governance_meetings', {
  id: col.id(),
  bodyId: col.ref('governance_bodies'),
  kind: col.internal(text('kind', { enum: MEETING_KINDS }).notNull()),
  title: col.internal(text('title').notNull()),
  startsAt: col.timestamp('starts_at').notNull(),
  endsAt: col.timestamp('ends_at').notNull(),
  spaceId: col.ref('core_spaces', { nullable: true }),
  place: col.internal(text('place')),
  onlineLink: col.internal(text('online_link')),
  state: col.internal(text('state', { enum: MEETING_STATES }).notNull().default('draft')),
  lateNoticeReason: col.internal(text('late_notice_reason')),
  agendaSentAt: col.timestamp('agenda_sent_at'),
  quorumMet: col.internal(integer('quorum_met', { mode: 'boolean' })),
  minutesDocumentId: col.ref('governance_documents', { nullable: true }),
  cancelReason: col.internal(text('cancel_reason')),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvm',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('governance_meetings_body').on(t.bodyId, t.startsAt),
    index('governance_meetings_state').on(t.state, t.startsAt),
    check('governance_meetings_kind', sql`${t.kind} IN (${inList(MEETING_KINDS)})`),
    check('governance_meetings_state_list', sql`${t.state} IN (${inList(MEETING_STATES)})`),
    check('governance_meetings_title', sql`length(${t.title}) BETWEEN 1 AND ${sql.raw(String(MEETING_LIMITS.title))}`),
    check('governance_meetings_times', sql`${t.endsAt} > ${t.startsAt}`),
    check('governance_meetings_place', sql`${t.place} IS NULL OR length(${t.place}) <= ${sql.raw(String(MEETING_LIMITS.place))}`),
    check('governance_meetings_link', sql`${t.onlineLink} IS NULL OR (length(${t.onlineLink}) <= ${sql.raw(String(MEETING_LIMITS.link))} AND ${t.onlineLink} LIKE 'https://%')`),
    check('governance_meetings_late', sql`${t.lateNoticeReason} IS NULL OR length(${t.lateNoticeReason}) <= ${sql.raw(String(MEETING_LIMITS.reason))}`),
    check('governance_meetings_cancel', sql`(${t.state} = 'cancelled') = (${t.cancelReason} IS NOT NULL) AND (${t.cancelReason} IS NULL OR length(${t.cancelReason}) <= ${sql.raw(String(MEETING_LIMITS.reason))})`),
    check('governance_meetings_sent', sql`(${t.state} = 'draft') = (${t.agendaSentAt} IS NULL) OR ${t.state} = 'cancelled'`),
  ],
})

export const meetingItems = defineTable('governance_meeting_items', {
  id: col.id(),
  meetingId: col.ref('governance_meetings'),
  position: col.internal(integer('position').notNull()),
  standard: col.internal(text('standard', { enum: STANDARD_ITEMS })),
  title: col.internal(text('title').notNull()),
  presenterPostId: col.ref('governance_posts', { nullable: true }),
  presenterAccountId: col.account('presenter_account_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  // Papers and background: the committee's business, never notes about a person (that is reserved business).
  notes: col.internal(text('notes')),
  reserved: col.internal(integer('reserved', { mode: 'boolean' }).notNull().default(false)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gva',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('governance_meeting_items_meeting').on(t.meetingId, t.position),
    uniqueIndex('governance_meeting_items_standard').on(t.meetingId, t.standard).where(sql`standard IS NOT NULL`),
    check('governance_meeting_items_standard_list', sql`${t.standard} IS NULL OR ${t.standard} IN (${inList(STANDARD_ITEMS)})`),
    check('governance_meeting_items_title', sql`length(${t.title}) BETWEEN 1 AND ${sql.raw(String(MEETING_LIMITS.title))}`),
    check('governance_meeting_items_presenter', sql`${t.presenterPostId} IS NULL OR ${t.presenterAccountId} IS NULL`),
    check('governance_meeting_items_notes', sql`${t.notes} IS NULL OR length(${t.notes}) <= ${sql.raw(String(MEETING_LIMITS.notes))}`),
  ],
})

export const meetingAttendance = defineTable('governance_meeting_attendance', {
  meetingId: col.ref('governance_meetings'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  // M3: true for the body's holders when the agenda was sent; false for one added on request.
  expected: col.internal(integer('expected', { mode: 'boolean' }).notNull()),
  status: col.internal(text('status', { enum: ATTENDANCE }).notNull().default('expected')),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'members',
  subject: 'account_id',
  extra: t => [
    primaryKey({ columns: [t.meetingId, t.accountId] }),
    index('governance_meeting_attendance_account').on(t.accountId),
    check('governance_meeting_attendance_status', sql`${t.status} IN (${inList(ATTENDANCE)})`),
  ],
})

// Actions (GV-29): a post-owned action is whoever holds the post on the day it is read (X1).
export const actions = defineTable('governance_actions', {
  id: col.id(),
  bodyId: col.ref('governance_bodies'),
  meetingId: col.ref('governance_meetings', { nullable: true }),
  itemId: col.ref('governance_meeting_items', { nullable: true }),
  words: col.freeText(text('words').notNull()),
  ownerPostId: col.ref('governance_posts', { nullable: true }),
  ownerAccountId: col.account('owner_account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  dueOn: col.localDate('due_on'),
  state: col.internal(text('state', { enum: ACTION_STATES }).notNull().default('open')),
  closedBy: col.account('closed_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  closedAt: col.timestamp('closed_at'),
  closeNote: col.freeText(text('close_note')),
  // X3: the due date the reminder was sent for, and the day the last overdue digest included it.
  remindedFor: col.localDate('reminded_for'),
  overdueToldOn: col.localDate('overdue_told_on'),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvx',
  realm: 'members',
  subject: { account: 'owner_account_id', unlinked: 'staff' },
  extra: t => [
    index('governance_actions_owner_account').on(t.ownerAccountId, t.state),
    index('governance_actions_owner_post').on(t.ownerPostId, t.state),
    index('governance_actions_body').on(t.bodyId, t.state, t.dueOn),
    index('governance_actions_meeting').on(t.meetingId),
    check('governance_actions_one_owner', sql`(${t.ownerPostId} IS NULL) <> (${t.ownerAccountId} IS NULL)`),
    check('governance_actions_state', sql`${t.state} IN (${inList(ACTION_STATES)})`),
    check('governance_actions_closed', sql`(${t.state} = 'open') = (${t.closedAt} IS NULL)`),
    check('governance_actions_words', sql`length(${t.words}) BETWEEN 1 AND ${sql.raw(String(ACTION_LIMITS.words))}`),
    check('governance_actions_note', sql`${t.closeNote} IS NULL OR length(${t.closeNote}) <= ${sql.raw(String(ACTION_LIMITS.note))}`),
    check('governance_actions_due', sql`${t.dueOn} IS NULL OR ${t.dueOn} GLOB ${DAY}`),
  ],
})
