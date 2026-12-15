// Elections (third round, spec 7; docs/specs/elections), part 2: twelve tables. The register says who
// voted and the ballot box what was voted; nothing joins them, and neither keeps a time (B1 to B9).
import { integer, text, check, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { ACTOR_ROLES, AUDIENCES, BALLOT_SOURCES, CHANNELS, CONTEST_KINDS, ELECTION_STATES, LIMITS, LOG_ACTIONS, NOMINATION_STATES, OFFICIAL_ROLES, QUORUM_KINDS, RESULT_STATES, SUPPORTER_KINDS, SUPPORTER_STATES, THRESHOLDS, TIE_HOW, VOTING } from '../../shared/elections'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
const most = (n: number) => sql.raw(String(n))
const DAY = sql.raw('\'[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]\'')
const MEMBERS = { realm: 'members' } as const

export const elections = defineTable('elections_elections', {
  id: col.id(),
  title: col.public(text('title').notNull()),
  notice: col.public(text('notice')),
  state: col.internal(text('state', { enum: ELECTION_STATES }).notNull().default('draft')),
  electorateRefs: col.internal(text('electorate_refs', { mode: 'json' }).notNull().$type<string[]>()),
  noticeAt: col.timestamp('notice_at'),
  nominationsOpenAt: col.timestamp('nominations_open_at'),
  nominationsCloseAt: col.timestamp('nominations_close_at'),
  votingOpensAt: col.timestamp('voting_opens_at').notNull(),
  votingClosesAt: col.timestamp('voting_closes_at').notNull(),
  meetingAt: col.timestamp('meeting_at'),
  meetingVenueId: col.ref('core_venues', { nullable: true }),
  quorumKind: col.internal(text('quorum_kind', { enum: QUORUM_KINDS }).notNull().default('none')),
  quorumValue: col.internal(integer('quorum_value')),
  receipts: col.internal(integer('receipts', { mode: 'boolean' }).notNull()),
  resultsAudience: col.internal(text('results_audience', { enum: AUDIENCES }).notNull()),
  challengeForSeconds: col.internal(integer('challenge_for_seconds').notNull()),
  cancelledReason: col.internal(text('cancelled_reason')),
  // C1: counting waits for the returning officer to say the paper ballots are all entered.
  paperEntryDoneAt: col.timestamp('paper_entry_done_at'),
  eligibleAtClose: col.internal(integer('eligible_at_close')),
  createdBy: col.account('created_by', { role: 'actor' }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ele',
  ...MEMBERS,
  subject: 'none',
  extra: t => [
    index('elections_elections_state').on(t.state, t.votingOpensAt),
    check('elections_elections_state_known', sql`${t.state} IN (${inList(ELECTION_STATES)})`),
    check('elections_elections_title', sql`length(${t.title}) BETWEEN 1 AND ${most(LIMITS.title)}`),
    check('elections_elections_notice', sql`${t.notice} IS NULL OR length(${t.notice}) <= ${most(LIMITS.notice)}`),
    check('elections_elections_refs', sql`json_array_length(${t.electorateRefs}) BETWEEN 1 AND ${most(LIMITS.refs)}`),
    check('elections_elections_nominations', sql`(${t.nominationsOpenAt} IS NULL) = (${t.nominationsCloseAt} IS NULL) AND (${t.nominationsCloseAt} IS NULL OR (${t.nominationsOpenAt} < ${t.nominationsCloseAt} AND ${t.nominationsCloseAt} <= ${t.votingOpensAt}))`),
    check('elections_elections_voting', sql`${t.votingOpensAt} < ${t.votingClosesAt}`),
    check('elections_elections_meeting', sql`${t.meetingAt} IS NULL OR ${t.meetingAt} BETWEEN ${t.votingOpensAt} AND ${t.votingClosesAt}`),
    check('elections_elections_quorum', sql`${t.quorumKind} IN (${inList(QUORUM_KINDS)}) AND ((${t.quorumKind} = 'none') = (${t.quorumValue} IS NULL)) AND (${t.quorumValue} IS NULL OR ${t.quorumValue} >= 1) AND (${t.quorumKind} <> 'share' OR ${t.quorumValue} <= ${most(LIMITS.share)})`),
    check('elections_elections_audience', sql`${t.resultsAudience} IN (${inList(AUDIENCES)})`),
    check('elections_elections_challenge', sql`${t.challengeForSeconds} >= 0`),
    check('elections_elections_cancelled', sql`(${t.state} = 'cancelled') = (${t.cancelledReason} IS NOT NULL) AND (${t.cancelledReason} IS NULL OR length(${t.cancelledReason}) BETWEEN 1 AND ${most(LIMITS.reason)})`),
    check('elections_elections_eligible', sql`${t.eligibleAtClose} IS NULL OR ${t.eligibleAtClose} >= 0`),
  ],
})

export const officials = defineTable('elections_officials', {
  id: col.id(),
  electionId: col.ref('elections_elections'),
  accountId: col.account('account_id', { role: 'subject' }),
  role: col.internal(text('role', { enum: OFFICIAL_ROLES }).notNull()),
  appointedBy: col.account('appointed_by', { role: 'actor' }),
  endedAt: col.timestamp('ended_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'elo',
  ...MEMBERS,
  subject: 'account_id',
  extra: t => [
    index('elections_officials_election').on(t.electionId),
    uniqueIndex('elections_officials_one_returning').on(t.electionId).where(sql`role = 'returning-officer' AND ended_at IS NULL`),
    check('elections_officials_role', sql`${t.role} IN (${inList(OFFICIAL_ROLES)})`),
  ],
})

export const contests = defineTable('elections_contests', {
  id: col.id(),
  electionId: col.ref('elections_elections'),
  kind: col.internal(text('kind', { enum: CONTEST_KINDS }).notNull()),
  title: col.public(text('title').notNull()),
  // `<kind>:<id>` from elections.subject; opaque here. Null for a free-text position or a motion.
  subjectRef: col.internal(text('subject_ref')),
  motionText: col.public(text('motion_text')),
  seats: col.internal(integer('seats').notNull().default(1)),
  method: col.internal(text('method').notNull()),
  threshold: col.internal(text('threshold', { enum: THRESHOLDS })),
  voting: col.internal(text('voting', { enum: VOTING }).notNull().default('ballot')),
  includeRon: col.internal(integer('include_ron', { mode: 'boolean' }).notNull().default(false)),
  candidateRefs: col.internal(text('candidate_refs', { mode: 'json' }).notNull().$type<string[]>().default(sql`'[]'`)),
  proposersNeeded: col.internal(integer('proposers_needed').notNull().default(0)),
  secondersNeeded: col.internal(integer('seconders_needed').notNull().default(0)),
  termFrom: col.localDate('term_from'),
  termTo: col.localDate('term_to'),
  speakingMinutes: col.internal(integer('speaking_minutes')),
  sort: col.internal(integer('sort_order').notNull().default(0)),
  withdrawnAt: col.timestamp('withdrawn_at'),
  // EL-34: set while the count stops at a tie it cannot break, for the officials' "Ties to resolve" card.
  tieWaitingAt: col.timestamp('tie_waiting_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'elc',
  ...MEMBERS,
  subject: 'none',
  extra: t => [
    index('elections_contests_election').on(t.electionId, t.sort),
    check('elections_contests_kind', sql`${t.kind} IN (${inList(CONTEST_KINDS)})`),
    check('elections_contests_title', sql`length(${t.title}) BETWEEN 1 AND ${most(LIMITS.title)}`),
    check('elections_contests_motion', sql`(${t.kind} = 'motion') = (${t.motionText} IS NOT NULL) AND (${t.motionText} IS NULL OR length(${t.motionText}) BETWEEN 1 AND ${most(LIMITS.motionText)})`),
    check('elections_contests_seats', sql`${t.seats} BETWEEN 1 AND ${most(LIMITS.seats)} AND (${t.kind} = 'seats' OR ${t.seats} = 1)`),
    check('elections_contests_threshold', sql`(${t.kind} = 'motion') = (${t.threshold} IS NOT NULL) AND (${t.threshold} IS NULL OR ${t.threshold} IN (${inList(THRESHOLDS)}))`),
    check('elections_contests_voting', sql`${t.voting} IN (${inList(VOTING)}) AND (${t.voting} = 'ballot' OR ${t.kind} = 'motion')`),
    check('elections_contests_ron', sql`${t.kind} = 'seats' OR ${t.includeRon} = 0`),
    check('elections_contests_refs', sql`json_array_length(${t.candidateRefs}) <= ${most(LIMITS.refs)}`),
    check('elections_contests_supporters', sql`${t.proposersNeeded} BETWEEN 0 AND ${most(LIMITS.supporters)} AND ${t.secondersNeeded} BETWEEN 0 AND ${most(LIMITS.supporters)}`),
    check('elections_contests_term', sql`(${t.termFrom} IS NULL OR ${t.termFrom} GLOB ${DAY}) AND (${t.termTo} IS NULL OR (${t.termTo} GLOB ${DAY} AND (${t.termFrom} IS NULL OR ${t.termFrom} <= ${t.termTo})))`),
    check('elections_contests_speaking', sql`${t.speakingMinutes} IS NULL OR ${t.speakingMinutes} BETWEEN 1 AND ${most(LIMITS.speakingMinutes)}`),
  ],
})

export const nominations = defineTable('elections_nominations', {
  id: col.id(),
  contestId: col.ref('elections_contests'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'handler' }),
  ballotName: col.public(text('ballot_name').notNull(), { erase: 'anonymise' }),
  manifesto: col.freeText(text('manifesto')),
  nominatedBy: col.account('nominated_by', { role: 'actor', nullable: true }),
  state: col.internal(text('state', { enum: NOMINATION_STATES }).notNull()),
  decidedBy: col.account('decided_by', { role: 'actor', nullable: true }),
  rejectionReason: col.freeText(text('rejection_reason')),
  submittedAt: col.timestamp('submitted_at'),
  withdrawnAt: col.timestamp('withdrawn_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'elm',
  ...MEMBERS,
  subject: 'account_id',
  extra: t => [
    index('elections_nominations_contest').on(t.contestId, t.state),
    index('elections_nominations_account').on(t.accountId),
    check('elections_nominations_state', sql`${t.state} IN (${inList(NOMINATION_STATES)})`),
    check('elections_nominations_name', sql`length(${t.ballotName}) BETWEEN 1 AND ${most(LIMITS.ballotName)}`),
    check('elections_nominations_rejected', sql`${t.state} <> 'rejected' OR ${t.rejectionReason} IS NOT NULL`),
  ],
})

export const supporters = defineTable('elections_supporters', {
  id: col.id(),
  nominationId: col.ref('elections_nominations'),
  accountId: col.account('account_id', { role: 'subject' }),
  kind: col.internal(text('kind', { enum: SUPPORTER_KINDS }).notNull()),
  state: col.internal(text('state', { enum: SUPPORTER_STATES }).notNull().default('requested')),
  answeredAt: col.timestamp('answered_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'els',
  ...MEMBERS,
  subject: 'account_id',
  onErasure: 'keep-row',
  extra: t => [
    index('elections_supporters_nomination').on(t.nominationId),
    index('elections_supporters_account').on(t.accountId),
    check('elections_supporters_kind', sql`${t.kind} IN (${inList(SUPPORTER_KINDS)})`),
    check('elections_supporters_state', sql`${t.state} IN (${inList(SUPPORTER_STATES)})`),
  ],
})

// The live register (question 8): a row when someone votes or an official adds or strikes them off.
// No time column at all, since the row is written at the moment of voting (B3).
export const register = defineTable('elections_register', {
  id: col.id(),
  electionId: col.ref('elections_elections'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'handler' }),
  voted: col.internal(integer('voted', { mode: 'boolean' }).notNull().default(false)),
  channel: col.internal(text('channel', { enum: CHANNELS })),
  addedBy: col.account('added_by', { role: 'actor', nullable: true }),
  removed: col.internal(integer('removed', { mode: 'boolean' }).notNull().default(false)),
}, {
  id: 'elv',
  ...MEMBERS,
  subject: 'account_id',
  random: true,
  timestamps: false,
  extra: t => [
    uniqueIndex('elections_register_voter').on(t.electionId, t.accountId),
    check('elections_register_channel', sql`(${t.voted} = 1) = (${t.channel} IS NOT NULL) AND (${t.channel} IS NULL OR ${t.channel} IN (${inList(CHANNELS)}))`),
    check('elections_register_struck', sql`NOT (${t.voted} = 1 AND ${t.removed} = 1)`),
  ],
})

// The ballot box: random ids, no time, stored in id order rather than the order cast. Not declared
// append-only because the prune and a cancellation delete it whole; no route ever updates a ballot.
export const ballots = defineTable('elections_ballots', {
  id: col.id(),
  electionId: col.ref('elections_elections'),
  contestId: col.ref('elections_contests'),
  choices: col.internal(text('choices', { mode: 'json' }).notNull().$type<string[]>()),
  source: col.internal(text('source', { enum: BALLOT_SOURCES }).notNull()),
  spoilt: col.internal(integer('spoilt', { mode: 'boolean' }).notNull().default(false)),
  receiptHash: col.internal(text('receipt_hash')),
}, {
  id: 'elb',
  ...MEMBERS,
  subject: 'none',
  random: true,
  timestamps: false,
  withoutRowid: true,
  extra: t => [
    index('elections_ballots_contest').on(t.contestId),
    index('elections_ballots_receipt').on(t.receiptHash),
    check('elections_ballots_source', sql`${t.source} IN (${inList(BALLOT_SOURCES)}) AND (${t.spoilt} = 0 OR ${t.source} = 'paper') AND (${t.receiptHash} IS NULL OR ${t.source} = 'online')`),
  ],
})

export const counts = defineTable('elections_counts', {
  id: col.id(),
  contestId: col.ref('elections_contests'),
  method: col.internal(text('method').notNull()),
  methodVersion: col.internal(text('method_version').notNull()),
  ballotDigest: col.internal(text('ballot_digest').notNull()),
  ballots: col.internal(integer('ballots').notNull()),
  blank: col.internal(integer('blank').notNull()),
  invalid: col.internal(integer('invalid').notNull()),
  quota: col.internal(integer('quota')),
  stages: col.internal(text('stages', { mode: 'json' }).notNull()),
  outcome: col.internal(text('outcome', { mode: 'json' }).notNull()),
  runBy: col.account('run_by', { role: 'actor' }),
  recountOf: col.ref('elections_counts', { nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'elk',
  ...MEMBERS,
  subject: 'none',
  appendOnly: true,
  extra: t => [index('elections_counts_contest').on(t.contestId)],
})

export const tieDraws = defineTable('elections_tie_draws', {
  id: col.id(),
  contestId: col.ref('elections_contests'),
  stage: col.internal(integer('stage').notNull()),
  among: col.internal(text('among', { mode: 'json' }).notNull().$type<string[]>()),
  chosen: col.internal(text('chosen').notNull()),
  how: col.internal(text('how', { enum: TIE_HOW }).notNull()),
  recordedBy: col.account('recorded_by', { role: 'actor' }),
  createdAt: col.createdAt(),
}, {
  id: 'elt',
  ...MEMBERS,
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('elections_tie_draws_contest').on(t.contestId),
    check('elections_tie_draws_among', sql`json_array_length(${t.among}) >= 2 AND ${t.how} IN (${inList(TIE_HOW)})`),
  ],
})

export const results = defineTable('elections_results', {
  id: col.id(),
  contestId: col.ref('elections_contests'),
  countId: col.ref('elections_counts', { nullable: true }),
  state: col.internal(text('state', { enum: RESULT_STATES }).notNull().default('provisional')),
  elected: col.internal(text('elected', { mode: 'json' }).notNull().$type<string[]>()),
  unfilled: col.internal(integer('unfilled').notNull()),
  carried: col.internal(integer('carried', { mode: 'boolean' })),
  quorate: col.internal(integer('quorate', { mode: 'boolean' }).notNull()),
  turnout: col.internal(integer('turnout').notNull()),
  // D4: open challenges hold the result provisional; the words are in the returning officer's inbox.
  challengesOpen: col.internal(integer('challenges_open').notNull().default(0)),
  declaredAt: col.timestamp('declared_at'),
  finalAt: col.timestamp('final_at'),
  voidAt: col.timestamp('void_at'),
  voidReason: col.internal(text('void_reason')),
  applied: col.internal(integer('applied', { mode: 'boolean' }).notNull().default(false)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'elr',
  ...MEMBERS,
  subject: 'none',
  extra: t => [
    uniqueIndex('elections_results_live').on(t.contestId).where(sql`state <> 'void'`),
    check('elections_results_state', sql`${t.state} IN (${inList(RESULT_STATES)})`),
    check('elections_results_void', sql`(${t.state} = 'void') = (${t.voidReason} IS NOT NULL) AND (${t.voidReason} IS NULL OR length(${t.voidReason}) BETWEEN 1 AND ${most(LIMITS.reason)})`),
    check('elections_results_figures', sql`${t.unfilled} >= 0 AND ${t.turnout} >= 0 AND ${t.challengesOpen} >= 0`),
  ],
})

export const tallies = defineTable('elections_tallies', {
  id: col.id(),
  contestId: col.ref('elections_contests'),
  for: col.internal(integer('for').notNull()),
  against: col.internal(integer('against').notNull()),
  abstain: col.internal(integer('abstain').notNull()),
  enteredBy: col.account('entered_by', { role: 'actor' }),
  createdAt: col.createdAt(),
}, {
  id: 'elh',
  ...MEMBERS,
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('elections_tallies_contest').on(t.contestId),
    check('elections_tallies_figures', sql`${t.for} >= 0 AND ${t.against} >= 0 AND ${t.abstain} >= 0`),
  ],
})

// The election log: numbers and ids only, never a name or free text (0011); who acted is core's audit.
export const log = defineTable('elections_log', {
  id: col.id(),
  electionId: col.ref('elections_elections'),
  action: col.internal(text('action', { enum: LOG_ACTIONS }).notNull()),
  figures: col.internal(text('figures', { mode: 'json' }).notNull().$type<Record<string, number | string | null>>().default(sql`'{}'`)),
  actorRole: col.internal(text('actor_role', { enum: ACTOR_ROLES })),
  createdAt: col.createdAt(),
}, {
  id: 'ell',
  ...MEMBERS,
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('elections_log_election').on(t.electionId, t.createdAt),
    check('elections_log_action', sql`${t.action} IN (${inList(LOG_ACTIONS)})`),
    check('elections_log_role', sql`${t.actorRole} IS NULL OR ${t.actorRole} IN (${inList(ACTOR_ROLES)})`),
  ],
})

export const tables = { elections, officials, contests, nominations, supporters, register, ballots, counts, tieDraws, results, tallies, log }
