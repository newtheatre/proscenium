// Communications' first-release tables (part 2): lists, consent wordings, subscriptions, consent
// records, campaigns and their recipients. Mailing templates, imports and segments come later.
import { integer, text, check, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { BASES, CAMPAIGN_KINDS, CAMPAIGN_STATES, CONSENT_ACTIONS, CONSENT_SOURCES, EXCLUDED_REASONS, JOIN_MODES, LIST_STATES, NOTICE_REASONS, RECIPIENT_STATES, SIDES, SUBSCRIPTION_SOURCES, SUBSCRIPTION_STATES, UNSUBSCRIBE_REASONS } from '../../shared/codes'

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))

/** A mailing list on one side. Side and basis lock after the first subscriber (COM-01). */
export const lists = defineTable('communications_lists', {
  id: col.id(),
  key: col.public(text('key').notNull()),
  name: col.public(text('name').notNull()),
  description: col.public(text('description')),
  side: col.internal(text('side', { enum: SIDES }).notNull()),
  joinMode: col.internal(text('join_mode', { enum: JOIN_MODES }).notNull()),
  sourceKey: col.internal(text('source_key')),
  sourceParams: col.internal(text('source_params', { mode: 'json' })),
  basis: col.internal(text('basis', { enum: BASES }).notNull()),
  doubleOptIn: col.internal(integer('double_opt_in', { mode: 'boolean' })),
  offerAtSignup: col.internal(integer('offer_at_signup', { mode: 'boolean' }).notNull().default(false)),
  offerAtCheckout: col.internal(integer('offer_at_checkout', { mode: 'boolean' }).notNull().default(false)),
  senderKey: col.internal(text('sender_key')),
  state: col.internal(text('state', { enum: LIST_STATES }).notNull().default('active')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'cml',
  realm: 'operational',
  subject: 'none',
  practice: 'copy',
  extra: t => [
    uniqueIndex('communications_lists_key').on(t.key),
    check('communications_lists_key_shape', sql`${t.key} GLOB '[a-z]*' AND ${t.key} NOT GLOB '*[^a-z0-9-]*' AND ${t.key} NOT GLOB '*--*' AND ${t.key} NOT GLOB '*-'`),
    check('communications_lists_name', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('communications_lists_description', sql`${t.description} IS NULL OR length(${t.description}) <= 300`),
    check('communications_lists_side', sql`${t.side} IN (${inList(SIDES)})`),
    check('communications_lists_join_mode', sql`${t.joinMode} IN (${inList(JOIN_MODES)})`),
    check('communications_lists_basis', sql`${t.basis} IN (${inList(BASES)})`),
    check('communications_lists_state', sql`${t.state} IN (${inList(LIST_STATES)})`),
    check('communications_lists_source', sql`(${t.joinMode} = 'automatic') = (${t.sourceKey} IS NOT NULL)`),
    // An open audience list is always consent-based.
    check('communications_lists_basis_rule', sql`${t.basis} = 'consent' OR ${t.side} = 'members' OR ${t.joinMode} = 'automatic'`),
  ],
})

/** The sentence beside the tick box, versioned per list and locale; the newest is shown (COM-02). */
export const consentWordings = defineTable('communications_consent_wordings', {
  id: col.id(),
  listId: col.ref('communications_lists'),
  locale: col.internal(text('locale').notNull()),
  version: col.internal(integer('version').notNull()),
  text: col.public(text('text').notNull()),
  publishedBy: col.account('published_by', { role: 'actor', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'cwd',
  realm: 'operational',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    uniqueIndex('communications_consent_wordings_version').on(t.listId, t.locale, t.version),
    check('communications_consent_wordings_version_positive', sql`${t.version} > 0`),
    check('communications_consent_wordings_text', sql`length(${t.text}) BETWEEN 1 AND 400`),
  ],
})

/**
 * One person on one list: an account, or an address that subscribed signed out. A row a merge set
 * aside has neither account_id nor email and names the account it returns to (part 2, R-34).
 */
export const subscriptions = defineTable('communications_subscriptions', {
  id: col.id(),
  listId: col.ref('communications_lists'),
  accountId: col.account('account_id', { role: 'subject', nullable: true, onMerge: 'move', reason: 'One subscription per person per list: (list_id, account_id) is unique' }),
  email: col.email('email', { erase: 'clear' }),
  locale: col.internal(text('locale').notNull()),
  side: col.internal(text('side', { enum: SIDES }).notNull()),
  state: col.personal(text('state', { enum: SUBSCRIPTION_STATES }).notNull(), { erase: 'clear' }),
  source: col.internal(text('source', { enum: SUBSCRIPTION_SOURCES }).notNull()),
  confirmTokenHash: col.internal(text('confirm_token_hash'), { erase: 'clear' }),
  confirmExpiresAt: col.timestamp('confirm_expires_at'),
  preferencesTokenHash: col.internal(text('preferences_token_hash'), { erase: 'clear' }),
  preferencesExpiresAt: col.timestamp('preferences_expires_at'),
  subscribedAt: col.timestamp('subscribed_at'),
  unsubscribedAt: col.timestamp('unsubscribed_at'),
  unsubscribeReason: col.internal(text('unsubscribe_reason', { enum: UNSUBSCRIBE_REASONS })),
  // Who a set-aside row returns to on undo: an actor column only because a table has one nullable subject.
  setAsideAccountId: col.account('set_aside_account_id', { role: 'actor', nullable: true }),
  setAsideMergeId: col.internal(text('set_aside_merge_id')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'csub',
  realm: { column: 'side' },
  subject: { account: 'account_id', unlinked: 'staff' },
  onErasure: 'delete-row',
  extra: t => [
    uniqueIndex('communications_subscriptions_account').on(t.listId, t.accountId).where(sql`${t.accountId} IS NOT NULL`),
    uniqueIndex('communications_subscriptions_email').on(t.listId, t.email).where(sql`${t.email} IS NOT NULL`),
    uniqueIndex('communications_subscriptions_confirm').on(t.confirmTokenHash).where(sql`${t.confirmTokenHash} IS NOT NULL`),
    uniqueIndex('communications_subscriptions_preferences').on(t.preferencesTokenHash).where(sql`${t.preferencesTokenHash} IS NOT NULL`),
    index('communications_subscriptions_state').on(t.listId, t.state),
    check('communications_subscriptions_one_subject', sql`(${t.accountId} IS NOT NULL) + (${t.email} IS NOT NULL) + (${t.setAsideAccountId} IS NOT NULL) = 1`),
    check('communications_subscriptions_set_aside', sql`(${t.setAsideAccountId} IS NULL) = (${t.setAsideMergeId} IS NULL)`),
    check('communications_subscriptions_side', sql`${t.side} IN (${inList(SIDES)})`),
    check('communications_subscriptions_state_values', sql`${t.state} IN (${inList(SUBSCRIPTION_STATES)})`),
    check('communications_subscriptions_source', sql`${t.source} IN (${inList(SUBSCRIPTION_SOURCES)})`),
    check('communications_subscriptions_reason', sql`${t.unsubscribeReason} IS NULL OR ${t.unsubscribeReason} IN (${inList(UNSUBSCRIBE_REASONS)})`),
    check('communications_subscriptions_preferences_pair', sql`(${t.preferencesTokenHash} IS NULL) = (${t.preferencesExpiresAt} IS NULL)`),
  ],
})

/** The evidence of every move of a subscription, in the same batch as the move (COM-05). */
export const consentRecords = defineTable('communications_consent_records', {
  id: col.id(),
  listId: col.ref('communications_lists'),
  accountId: col.account('account_id', { role: 'subject', nullable: true }),
  email: col.email('email', { erase: 'clear' }),
  side: col.internal(text('side', { enum: SIDES }).notNull()),
  action: col.internal(text('action', { enum: CONSENT_ACTIONS }).notNull()),
  source: col.internal(text('source', { enum: CONSENT_SOURCES }).notNull()),
  wordingId: col.ref('communications_consent_wordings', { nullable: true }),
  originType: col.internal(text('origin_type')),
  originId: col.internal(text('origin_id')),
  actorId: col.account('actor_id', { role: 'actor', nullable: true }),
  statement: col.freeText(text('statement')),
  createdAt: col.createdAt(),
}, {
  id: 'ccon',
  realm: { column: 'side' },
  subject: { account: 'account_id', unlinked: 'staff' },
  // Deleted consent.record-retention after the subscription ends (part 4); never younger than a year.
  retention: 'communications.consent.record-retention',
  appendOnly: true,
  sweptAfter: { column: 'created_at', floor: '365d' }, // not-policy: the least consent.record-retention allows
  extra: t => [
    index('communications_consent_records_account').on(t.accountId, t.listId, t.createdAt),
    index('communications_consent_records_list').on(t.listId, t.createdAt),
    check('communications_consent_records_side', sql`${t.side} IN (${inList(SIDES)})`),
    check('communications_consent_records_action', sql`${t.action} IN (${inList(CONSENT_ACTIONS)})`),
    check('communications_consent_records_source', sql`${t.source} IN (${inList(CONSENT_SOURCES)})`),
    check('communications_consent_records_statement', sql`${t.statement} IS NULL OR length(${t.statement}) <= 500`),
  ],
})

/** A mailing or a notice. The body freezes once sending starts (part 3). */
export const campaigns = defineTable('communications_campaigns', {
  id: col.id(),
  kind: col.internal(text('kind', { enum: CAMPAIGN_KINDS }).notNull()),
  side: col.internal(text('side', { enum: SIDES }).notNull()),
  name: col.internal(text('name').notNull()),
  listId: col.ref('communications_lists', { nullable: true }),
  audience: col.internal(text('audience', { mode: 'json' })),
  aboutType: col.internal(text('about_type')),
  aboutId: col.internal(text('about_id')),
  reason: col.internal(text('reason', { enum: NOTICE_REASONS })),
  subject: col.internal(text('subject')),
  preheader: col.internal(text('preheader')),
  body: col.internal(text('body')),
  channels: col.internal(text('channels', { mode: 'json' }).notNull()),
  senderKey: col.internal(text('sender_key')),
  state: col.internal(text('state', { enum: CAMPAIGN_STATES }).notNull().default('draft')),
  scheduledFor: col.timestamp('scheduled_for'),
  createdBy: col.account('created_by', { role: 'actor', nullable: true }),
  approvedBy: col.account('approved_by', { role: 'actor', nullable: true }),
  sentBy: col.account('sent_by', { role: 'actor', nullable: true }),
  startedAt: col.timestamp('started_at'),
  finishedAt: col.timestamp('finished_at'),
  recipientsTotal: col.internal(integer('recipients_total').notNull().default(0)),
  handedCount: col.internal(integer('handed_count').notNull().default(0)),
  excludedCount: col.internal(integer('excluded_count').notNull().default(0)),
  result: col.internal(text('result', { mode: 'json' })),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'cam',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('communications_campaigns_state').on(t.state, t.scheduledFor),
    index('communications_campaigns_about').on(t.aboutType, t.aboutId),
    check('communications_campaigns_kind', sql`${t.kind} IN (${inList(CAMPAIGN_KINDS)})`),
    check('communications_campaigns_side', sql`${t.side} IN (${inList(SIDES)})`),
    check('communications_campaigns_state_values', sql`${t.state} IN (${inList(CAMPAIGN_STATES)})`),
    check('communications_campaigns_name', sql`length(${t.name}) BETWEEN 1 AND 120`),
    check('communications_campaigns_subject', sql`${t.subject} IS NULL OR length(${t.subject}) <= 150`),
    check('communications_campaigns_preheader', sql`${t.preheader} IS NULL OR length(${t.preheader}) <= 150`),
    check('communications_campaigns_mailing_list', sql`${t.kind} = 'notice' OR ${t.listId} IS NOT NULL`),
    check('communications_campaigns_notice_reason', sql`${t.kind} = 'mailing' OR ${t.reason} IN (${inList(NOTICE_REASONS)})`),
    check('communications_campaigns_subject_to_leave_draft', sql`${t.state} = 'draft' OR ${t.subject} IS NOT NULL`),
  ],
})

/** Who a campaign's snapshot chose, and whether each was handed to core or excluded, and why. */
export const campaignRecipients = defineTable('communications_campaign_recipients', {
  id: col.id(),
  campaignId: col.ref('communications_campaigns'),
  accountId: col.account('account_id', { role: 'subject', nullable: true }),
  email: col.email('email', { erase: 'clear' }),
  locale: col.internal(text('locale').notNull()),
  side: col.internal(text('side', { enum: SIDES }).notNull()),
  state: col.internal(text('state', { enum: RECIPIENT_STATES }).notNull()),
  reason: col.internal(text('reason', { enum: EXCLUDED_REASONS })),
  trancheNo: col.internal(integer('tranche_no').notNull()),
  handedAt: col.timestamp('handed_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'crcp',
  realm: { column: 'side' },
  subject: { account: 'account_id', unlinked: 'staff' },
  retention: 'communications.campaigns.recipient-retention',
  extra: t => [
    uniqueIndex('communications_campaign_recipients_account').on(t.campaignId, t.accountId).where(sql`${t.accountId} IS NOT NULL`),
    uniqueIndex('communications_campaign_recipients_email').on(t.campaignId, t.email).where(sql`${t.email} IS NOT NULL`),
    index('communications_campaign_recipients_tranche').on(t.campaignId, t.state, t.trancheNo),
    check('communications_campaign_recipients_side', sql`${t.side} IN (${inList(SIDES)})`),
    check('communications_campaign_recipients_state', sql`${t.state} IN (${inList(RECIPIENT_STATES)})`),
    check('communications_campaign_recipients_reason', sql`${t.reason} IS NULL OR ${t.reason} IN (${inList(EXCLUDED_REASONS)})`),
  ],
})

export const tables = { lists, consentWordings, subscriptions, consentRecords, campaigns, campaignRecipients }
