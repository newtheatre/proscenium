// Governance (third round, spec 6; docs/specs/governance), part 2: bodies, their posts and terms of
// office. A term is append-only and ends by a row in governance_term_ends, so history says who held
// what on any date. The register, handover, feedback and meetings add their tables with their stories.
import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { ATTENDANCE, CAPACITIES, DOCUMENT_LIMITS, END_REASONS, FEEDBACK_KINDS, FEEDBACK_LIMITS, FEEDBACK_SHELLS, FEEDBACK_STATES, HANDOVER_LIMITS, HANDOVER_STATES, LIMITS, MEETING_KINDS, MEETING_LIMITS, MEETING_STATES, SIGN_OFF_KINDS, STANDARD_ITEMS, TERM_RULES, UPSTREAM_STATES, VISIBILITIES } from '../../shared/governance'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
const DAY = sql.raw('\'[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]\'')

// Bodies and posts: the theatre's own setup, ordered, listed publicly or not, archived not deleted.
const listing = () => ({
  listed: col.internal(integer('listed', { mode: 'boolean' }).notNull().default(true)),
  sort: col.internal(integer('sort_order').notNull().default(0)),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
})
const SETUP = { realm: 'operational', subject: 'none', practice: 'copy' } as const

export const bodies = defineTable('governance_bodies', {
  id: col.id(),
  name: col.public(text('name').notNull()),
  description: col.public(text('description')),
  // M5: present holders needed for a meeting to be quorate, 1 to 50 (checked by the route, not rebuilt into a check).
  quorum: col.internal(integer('quorum')),
  // M6: the post that owns the body's minutes, such as the Secretary.
  minutesPostId: col.internal(text('minutes_post_id')),
  ...listing(),
}, {
  id: 'gvb',
  ...SETUP,
  extra: t => [
    uniqueIndex('governance_bodies_name').on(t.name).where(sql`archived_at IS NULL`),
    check('governance_bodies_name_length', sql`length(${t.name}) BETWEEN 1 AND ${sql.raw(String(LIMITS.bodyName))}`),
    check('governance_bodies_description', sql`${t.description} IS NULL OR length(${t.description}) <= ${sql.raw(String(LIMITS.bodyDescription))}`),
  ],
})

export const posts = defineTable('governance_posts', {
  id: col.id(),
  bodyId: col.ref('governance_bodies'),
  key: col.internal(text('key').notNull()),
  name: col.public(text('name').notNull()),
  description: col.public(text('description')),
  // A post's own address, never a person's; shown publicly.
  roleAddress: col.public(text('role_address')),
  seats: col.internal(integer('seats').notNull().default(1)),
  electable: col.internal(integer('electable', { mode: 'boolean' }).notNull().default(false)),
  termRule: col.internal(text('term_rule', { enum: TERM_RULES }).notNull()),
  termDays: col.internal(integer('term_days')),
  // core.requirement references a holder must meet when a term is recorded (T2).
  requirements: col.internal(text('requirements', { mode: 'json' }).notNull().$type<string[]>().default(sql`'[]'`)),
  ...listing(),
}, {
  id: 'gvp',
  ...SETUP,
  extra: t => [
    uniqueIndex('governance_posts_key').on(t.key),
    index('governance_posts_body').on(t.bodyId, t.sort),
    check('governance_posts_key_shape', sql`length(${t.key}) BETWEEN 1 AND ${sql.raw(String(LIMITS.postKey))} AND ${t.key} NOT GLOB '*[^a-z0-9-]*'`),
    check('governance_posts_name_length', sql`length(${t.name}) BETWEEN 1 AND ${sql.raw(String(LIMITS.postName))}`),
    check('governance_posts_description', sql`${t.description} IS NULL OR length(${t.description}) <= ${sql.raw(String(LIMITS.postDescription))}`),
    check('governance_posts_role_address', sql`${t.roleAddress} IS NULL OR length(${t.roleAddress}) <= ${sql.raw(String(LIMITS.roleAddress))}`),
    check('governance_posts_seats', sql`${t.seats} BETWEEN 1 AND ${sql.raw(String(LIMITS.seats))}`),
    check('governance_posts_rule', sql`${t.termRule} IN (${inList(TERM_RULES)})`),
    check('governance_posts_days', sql`(${t.termRule} = 'days') = (${t.termDays} IS NOT NULL) AND (${t.termDays} IS NULL OR ${t.termDays} BETWEEN 1 AND ${sql.raw(String(LIMITS.termDays))})`),
    check('governance_posts_requirements', sql`json_array_length(${t.requirements}) <= ${sql.raw(String(LIMITS.requirements))}`),
  ],
})

export const terms = defineTable('governance_terms', {
  id: col.id(),
  postId: col.ref('governance_posts'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  capacity: col.internal(text('capacity', { enum: CAPACITIES }).notNull()),
  startsOn: col.localDate('starts_on').notNull(),
  // The planned last day; null only for a post whose rule is open.
  endsOn: col.localDate('ends_on'),
  // Opaque `<record type>:<id>`, such as an election result.
  source: col.internal(text('source')),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
}, {
  id: 'gvt',
  realm: 'members',
  subject: 'account_id',
  appendOnly: true,
  extra: t => [
    index('governance_terms_post').on(t.postId, t.startsOn),
    index('governance_terms_account').on(t.accountId),
    index('governance_terms_ends').on(t.endsOn),
    check('governance_terms_capacity', sql`${t.capacity} IN (${inList(CAPACITIES)})`),
    check('governance_terms_starts', sql`${t.startsOn} GLOB ${DAY}`),
    check('governance_terms_ends_after', sql`${t.endsOn} IS NULL OR (${t.endsOn} GLOB ${DAY} AND ${t.endsOn} >= ${t.startsOn})`),
    check('governance_terms_source', sql`${t.source} IS NULL OR length(${t.source}) <= ${sql.raw(String(LIMITS.source))}`),
  ],
})

export const termEnds = defineTable('governance_term_ends', {
  termId: col.ref('governance_terms'),
  endedOn: col.localDate('ended_on').notNull(),
  // No free text: a reason is never a personal note.
  reason: col.internal(text('reason', { enum: END_REASONS }).notNull()),
  endedBy: col.account('ended_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  realm: 'members',
  subject: { via: 'term_id' },
  appendOnly: true,
  extra: t => [
    primaryKey({ columns: [t.termId] }),
    check('governance_term_ends_reason', sql`${t.reason} IN (${inList(END_REASONS)})`),
    check('governance_term_ends_day', sql`${t.endedOn} GLOB ${DAY}`),
  ],
})

export const termListings = defineTable('governance_term_listings', {
  termId: col.ref('governance_terms'),
  // The holder's agreement to be named publicly (T8).
  showName: col.internal(integer('show_name', { mode: 'boolean' }).notNull().default(false)),
  displayName: col.personal(text('display_name')),
  bio: col.freeText(text('bio')),
  agreedBy: col.account('agreed_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  realm: 'members',
  subject: { via: 'term_id' },
  extra: t => [
    primaryKey({ columns: [t.termId] }),
    check('governance_term_listings_name', sql`${t.displayName} IS NULL OR length(${t.displayName}) BETWEEN 1 AND ${sql.raw(String(LIMITS.displayName))}`),
    check('governance_term_listings_bio', sql`${t.bio} IS NULL OR length(${t.bio}) <= ${sql.raw(String(LIMITS.bio))}`),
  ],
})

// The document register (GV-07 to GV-09): a document's state is derived from its review date and
// its versions' sign-offs, never stored. Versions and sign-offs are append-only.
export const documents = defineTable('governance_documents', {
  id: col.id(),
  kind: col.internal(text('kind').notNull()),
  title: col.internal(text('title').notNull()),
  summary: col.internal(text('summary')),
  recordType: col.internal(text('record_type')),
  recordId: col.internal(text('record_id')),
  ownerPostId: col.ref('governance_posts', { nullable: true }),
  ownerAccountId: col.account('owner_account_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  reviewEveryDays: col.internal(integer('review_every_days')),
  nextReviewOn: col.localDate('next_review_on'),
  visibility: col.internal(text('visibility', { enum: VISIBILITIES }).notNull().default('staff')),
  policyId: col.internal(text('policy_id')),
  // The review date each was last told for (D7): told once per review date, and again after a sign-off moves it.
  reviewWarnedFor: col.localDate('review_warned_for'),
  lapseAnnouncedFor: col.localDate('lapse_announced_for'),
  retiredAt: col.timestamp('retired_at'),
  retiredBy: col.account('retired_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvd',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('governance_documents_record').on(t.recordType, t.recordId, t.kind),
    index('governance_documents_review').on(t.nextReviewOn),
    index('governance_documents_owner_post').on(t.ownerPostId),
    index('governance_documents_owner_account').on(t.ownerAccountId),
    check('governance_documents_one_owner', sql`(${t.ownerPostId} IS NULL) <> (${t.ownerAccountId} IS NULL)`),
    check('governance_documents_record_pair', sql`(${t.recordType} IS NULL) = (${t.recordId} IS NULL)`),
    check('governance_documents_title', sql`length(${t.title}) BETWEEN 1 AND ${sql.raw(String(DOCUMENT_LIMITS.title))}`),
    check('governance_documents_summary', sql`${t.summary} IS NULL OR length(${t.summary}) <= ${sql.raw(String(DOCUMENT_LIMITS.summary))}`),
    check('governance_documents_review_days', sql`${t.reviewEveryDays} IS NULL OR ${t.reviewEveryDays} BETWEEN 1 AND ${sql.raw(String(DOCUMENT_LIMITS.reviewDays))}`),
    check('governance_documents_visibility', sql`${t.visibility} IN (${inList(VISIBILITIES)})`),
    check('governance_documents_review_day', sql`${t.nextReviewOn} IS NULL OR ${t.nextReviewOn} GLOB ${DAY}`),
  ],
})

export const documentVersions = defineTable('governance_document_versions', {
  id: col.id(),
  documentId: col.ref('governance_documents'),
  number: col.internal(integer('number').notNull()),
  fileId: col.ref('core_files', { nullable: true }),
  policyVersionId: col.ref('core_policy_versions', { nullable: true }),
  changeNote: col.internal(text('change_note')),
  uploadedBy: col.account('uploaded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'gdv',
  realm: 'operational',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    uniqueIndex('governance_document_versions_number').on(t.documentId, t.number),
    check('governance_document_versions_from_one', sql`${t.number} >= 1`),
    check('governance_document_versions_content', sql`(${t.fileId} IS NULL) <> (${t.policyVersionId} IS NULL)`),
    check('governance_document_versions_note', sql`${t.changeNote} IS NULL OR length(${t.changeNote}) <= ${sql.raw(String(DOCUMENT_LIMITS.changeNote))}`),
  ],
})

export const signOffs = defineTable('governance_sign_offs', {
  id: col.id(),
  versionId: col.ref('governance_document_versions'),
  kind: col.internal(text('kind', { enum: SIGN_OFF_KINDS }).notNull()),
  accountId: col.account('account_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  // The post the signer held then, copied as text so it reads right after the term ends.
  capacity: col.internal(text('capacity')),
  signedAt: col.timestamp('signed_at').notNull(),
}, {
  id: 'gvs',
  realm: 'operational',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('governance_sign_offs_version').on(t.versionId),
    check('governance_sign_offs_kind', sql`${t.kind} IN (${inList(SIGN_OFF_KINDS)})`),
    check('governance_sign_offs_capacity', sql`${t.capacity} IS NULL OR length(${t.capacity}) <= ${sql.raw(String(LIMITS.postName))}`),
  ],
})

// Feedback (GV-10, GV-11): a report from a staff screen and its triage. State changes, so not
// append-only; the reporter's words and browser go on erasure.
export const feedback = defineTable('governance_feedback', {
  id: col.id(),
  reporterId: col.account('reporter_id', { role: 'subject', onMerge: 'alias' }),
  kind: col.internal(text('kind', { enum: FEEDBACK_KINDS }).notNull()),
  body: col.freeText(text('body').notNull()),
  pagePath: col.internal(text('page_path').notNull()),
  shell: col.internal(text('shell', { enum: FEEDBACK_SHELLS }).notNull()),
  module: col.internal(text('module')),
  userAgent: col.personal(text('user_agent'), { erase: 'clear' }),
  recentFailures: col.internal(text('recent_failures', { mode: 'json' }).$type<{ method: string, path: string, status: number, at: number }[]>().default(sql`'[]'`), { erase: 'clear' }),
  state: col.internal(text('state', { enum: FEEDBACK_STATES }).notNull().default('new')),
  forwardedRef: col.internal(text('forwarded_ref')),
  triageNote: col.freeText(text('triage_note')),
  handledBy: col.account('handled_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  handledAt: col.timestamp('handled_at'),
  sendWordsUpstream: col.internal(integer('send_words_upstream', { mode: 'boolean' }).notNull().default(false)),
  upstreamState: col.internal(text('upstream_state', { enum: UPSTREAM_STATES }).notNull().default('not_sent')),
  upstreamRef: col.internal(text('upstream_ref')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvf',
  realm: 'operational',
  retention: 'governance.feedback.keep-for',
  extra: t => [
    index('governance_feedback_state').on(t.state, t.createdAt),
    index('governance_feedback_reporter').on(t.reporterId, t.createdAt),
    check('governance_feedback_handled', sql`(${t.state} = 'new') = (${t.handledAt} IS NULL)`),
    check('governance_feedback_kind', sql`${t.kind} IN (${inList(FEEDBACK_KINDS)})`),
    check('governance_feedback_shell', sql`${t.shell} IN (${inList(FEEDBACK_SHELLS)})`),
    check('governance_feedback_state_list', sql`${t.state} IN (${inList(FEEDBACK_STATES)})`),
    check('governance_feedback_upstream', sql`${t.upstreamState} IN (${inList(UPSTREAM_STATES)})`),
    check('governance_feedback_body', sql`length(${t.body}) BETWEEN 1 AND ${sql.raw(String(FEEDBACK_LIMITS.body))}`),
    check('governance_feedback_path', sql`length(${t.pagePath}) BETWEEN 1 AND ${sql.raw(String(FEEDBACK_LIMITS.pagePath))}`),
    check('governance_feedback_agent', sql`${t.userAgent} IS NULL OR length(${t.userAgent}) <= ${sql.raw(String(FEEDBACK_LIMITS.userAgent))}`),
    check('governance_feedback_ref', sql`${t.forwardedRef} IS NULL OR length(${t.forwardedRef}) <= ${sql.raw(String(FEEDBACK_LIMITS.ref))}`),
    check('governance_feedback_note', sql`${t.triageNote} IS NULL OR length(${t.triageNote}) <= ${sql.raw(String(FEEDBACK_LIMITS.note))}`),
  ],
})

// Handover (GV-12 to GV-14): a post's checklist carried year to year, and a pack per post and year
// with its own copy of the checklist, the outgoing holder's notes and the sections frozen when ready.
export const checklistItems = defineTable('governance_post_checklist_items', {
  id: col.id(),
  postId: col.ref('governance_posts'),
  text: col.internal(text('text').notNull()),
  sort: col.internal(integer('sort_order').notNull().default(0)),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
}, {
  id: 'gvc',
  ...SETUP,
  extra: t => [
    index('governance_post_checklist_items_post').on(t.postId, t.sort),
    check('governance_post_checklist_items_text', sql`length(${t.text}) BETWEEN 1 AND ${sql.raw(String(HANDOVER_LIMITS.item))}`),
  ],
})

export const handoverPacks = defineTable('governance_handover_packs', {
  id: col.id(),
  postId: col.ref('governance_posts'),
  // The first day of the committee year the pack hands over into.
  yearFrom: col.localDate('year_from').notNull(),
  termId: col.ref('governance_terms', { nullable: true }),
  outgoingAccountId: col.account('outgoing_account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  incomingTermId: col.ref('governance_terms', { nullable: true }),
  state: col.internal(text('state', { enum: HANDOVER_STATES }).notNull().default('open')),
  readyAt: col.timestamp('ready_at'),
  receivedAt: col.timestamp('received_at'),
  receivedBy: col.account('received_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvh',
  realm: 'members',
  subject: { account: 'outgoing_account_id', unlinked: 'staff' },
  extra: t => [
    uniqueIndex('governance_handover_packs_year').on(t.postId, t.yearFrom),
    index('governance_handover_packs_outgoing').on(t.outgoingAccountId),
    check('governance_handover_packs_state', sql`${t.state} IN (${inList(HANDOVER_STATES)})`),
    check('governance_handover_packs_year_from', sql`${t.yearFrom} GLOB ${DAY}`),
    check('governance_handover_packs_ready', sql`(${t.state} = 'open') = (${t.readyAt} IS NULL)`),
    check('governance_handover_packs_received', sql`(${t.state} = 'received') = (${t.receivedAt} IS NOT NULL)`),
  ],
})

export const handoverItems = defineTable('governance_handover_items', {
  id: col.id(),
  packId: col.ref('governance_handover_packs'),
  text: col.internal(text('text').notNull()),
  doneAt: col.timestamp('done_at'),
  doneBy: col.account('done_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  sort: col.internal(integer('sort_order').notNull().default(0)),
  createdAt: col.createdAt(),
}, {
  id: 'gvi',
  realm: 'members',
  subject: { via: 'pack_id' },
  extra: t => [
    index('governance_handover_items_pack').on(t.packId, t.sort),
    check('governance_handover_items_text', sql`length(${t.text}) BETWEEN 1 AND ${sql.raw(String(HANDOVER_LIMITS.item))}`),
  ],
})

export const handoverNotes = defineTable('governance_handover_notes', {
  id: col.id(),
  packId: col.ref('governance_handover_packs'),
  heading: col.internal(text('heading').notNull()),
  body: col.freeText(text('body').notNull()),
  authorId: col.account('author_id', { role: 'actor', onMerge: 'alias' }),
  sort: col.internal(integer('sort_order').notNull().default(0)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gvn',
  realm: 'members',
  subject: { via: 'pack_id' },
  extra: t => [
    index('governance_handover_notes_pack').on(t.packId, t.sort),
    check('governance_handover_notes_heading', sql`length(${t.heading}) BETWEEN 1 AND ${sql.raw(String(HANDOVER_LIMITS.heading))}`),
    check('governance_handover_notes_body', sql`length(${t.body}) BETWEEN 1 AND ${sql.raw(String(HANDOVER_LIMITS.note))}`),
  ],
})

// A contributed section as it stood when the pack was marked ready: aggregates and links only.
export const handoverSections = defineTable('governance_handover_sections', {
  packId: col.ref('governance_handover_packs'),
  section: col.internal(text('section').notNull()),
  // Null: the section failed when the pack was marked ready, and reads "Not available".
  blocks: col.internal(text('blocks', { mode: 'json' }).$type<unknown[]>()),
  takenAt: col.timestamp('taken_at').notNull(),
}, {
  realm: 'members',
  subject: { via: 'pack_id' },
  extra: t => [primaryKey({ columns: [t.packId, t.section] })],
})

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

export const tables = { bodies, posts, terms, termEnds, termListings, documents, documentVersions, signOffs, feedback, checklistItems, handoverPacks, handoverItems, handoverNotes, handoverSections, meetings, meetingItems, meetingAttendance }
