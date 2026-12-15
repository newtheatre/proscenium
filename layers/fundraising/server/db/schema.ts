// Fundraising (third round, spec 10, part 2): funds, campaigns, donations, Gift Aid declarations and
// claims so far. A donation is what a charity needs about a gift; its money lives in Payments and Finance.
import { check, index, integer, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { grantApplications, grantReports } from './grants'
import { companyMoves } from './company-moves'

export const FUND_STATES = ['active', 'archived'] as const
export const CHANNELS = ['online', 'checkout', 'till', 'recorded', 'collection', 'regular'] as const
export const HOW_RECEIVED = ['card', 'cash', 'cheque', 'bank-transfer', 'elsewhere'] as const
export const DONATION_STATES = ['pending', 'received', 'abandoned', 'refunded'] as const
export const GIFT_AID = ['none', 'eligible', 'claimed', 'adjusted', 'ineligible'] as const
export const SDS = ['none', 'eligible', 'claimed', 'excluded'] as const
export const CAMPAIGN_STATES = ['draft', 'open', 'closed', 'archived'] as const
export const LIST_AMOUNTS = ['none', 'band', 'exact'] as const
export const DECLARATION_KINDS = ['single', 'enduring'] as const
export const DECLARATION_METHODS = ['online', 'paper', 'oral'] as const
export const ENDING_REASONS = ['donor-cancelled', 'superseded', 'not-a-taxpayer', 'entered-in-error'] as const
export const GIFT_AID_REASONS = ['no-declaration', 'organisation', 'benefit', 'too-late'] as const
export const CLAIM_STATES = ['draft', 'ready', 'submitted', 'paid', 'cancelled'] as const
export const CLAIM_LINE_KINDS = ['claim', 'adjustment'] as const
export const SPONSORSHIP_STATES = ['proposed', 'agreed', 'active', 'ended', 'lapsed', 'withdrawn'] as const
export const COVERS = ['theatre', 'season', 'production'] as const

const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))

/** Where gifts go. Each fund has its own donations and Gift Aid income accounts. Never deleted. */
export const funds = defineTable('fundraising_funds', {
  id: col.id(),
  name: col.public(text('name').notNull()),
  purpose: col.public(text('purpose')),
  restricted: col.internal(integer('restricted', { mode: 'boolean' }).notNull().default(false)),
  isDefault: col.internal(integer('is_default', { mode: 'boolean' }).notNull().default(false)),
  offered: col.internal(integer('offered', { mode: 'boolean' }).notNull().default(true)),
  state: col.internal(text('state', { enum: FUND_STATES }).notNull().default('active')),
  sort: col.internal(integer('sort').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gfd',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('fundraising_funds_one_default').on(t.isDefault).where(sql`is_default = 1 AND state = 'active'`),
    uniqueIndex('fundraising_funds_name').on(sql`lower(name)`).where(sql`state = 'active'`),
    check('fundraising_funds_state', sql`${t.state} IN (${inList(FUND_STATES)})`),
    check('fundraising_funds_name_length', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('fundraising_funds_purpose', sql`${t.restricted} = 0 OR length(coalesce(${t.purpose}, '')) > 0`),
    check('fundraising_funds_default_active', sql`${t.isDefault} = 0 OR ${t.state} = 'active'`),
  ],
})

/** Appeals with a page of their own (part 2, Campaigns). Every gift to one goes to its fund (D4). */
export const campaigns = defineTable('fundraising_campaigns', {
  id: col.id(),
  slug: col.public(text('slug').notNull()),
  title: col.public(text('title').notNull()),
  summary: col.public(text('summary').notNull()),
  body: col.public(text('body')),
  // P2: shown on its page and card, described for those who cannot see it.
  imageFileId: col.ref('core_files', { nullable: true }),
  fundId: col.ref('fundraising_funds'),
  productionId: col.internal(text('production_id')),
  targetMinor: col.minor('target_minor'),
  currency: col.currency('currency').notNull(),
  offsetMinor: col.minor('offset_minor').notNull().default(0),
  offsetNote: col.internal(text('offset_note')),
  opensAt: col.timestamp('opens_at').notNull(),
  closesAt: col.timestamp('closes_at'),
  // Published but waiting for opens_at: the task opens it then.
  publishedAt: col.timestamp('published_at'),
  state: col.internal(text('state', { enum: CAMPAIGN_STATES }).notNull().default('draft')),
  showTotal: col.internal(integer('show_total', { mode: 'boolean' }).notNull()),
  countGiftAid: col.internal(integer('count_gift_aid', { mode: 'boolean' }).notNull()),
  listNames: col.internal(integer('list_names', { mode: 'boolean' }).notNull().default(false)),
  listAmounts: col.internal(text('list_amounts', { enum: LIST_AMOUNTS }).notNull().default('none')),
  targetReachedAt: col.timestamp('target_reached_at'),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gcp',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('fundraising_campaigns_slug').on(t.slug),
    index('fundraising_campaigns_state').on(t.state, t.opensAt),
    index('fundraising_campaigns_production').on(t.productionId),
    check('fundraising_campaigns_state', sql`${t.state} IN (${inList(CAMPAIGN_STATES)})`),
    check('fundraising_campaigns_list_amounts', sql`${t.listAmounts} IN (${inList(LIST_AMOUNTS)})`),
    check('fundraising_campaigns_slug_shape', sql`${t.slug} GLOB '[a-z0-9]*' AND ${t.slug} NOT GLOB '*[^a-z0-9-]*' AND ${t.slug} NOT LIKE '%-' AND length(${t.slug}) <= 80`),
    check('fundraising_campaigns_title', sql`length(${t.title}) BETWEEN 1 AND 120`),
    check('fundraising_campaigns_summary', sql`length(${t.summary}) BETWEEN 1 AND 200`),
    check('fundraising_campaigns_target', sql`${t.targetMinor} IS NULL OR ${t.targetMinor} > 0`),
    check('fundraising_campaigns_offset', sql`${t.offsetMinor} >= 0 AND (${t.offsetMinor} = 0 OR length(coalesce(${t.offsetNote}, '')) > 0)`),
    check('fundraising_campaigns_closes', sql`${t.closesAt} IS NULL OR ${t.closesAt} > ${t.opensAt}`),
  ],
})

/** Every gift (part 2, Donations). Its amount, fund and channel are fixed once received (D4). */
export const donations = defineTable('fundraising_donations', {
  id: col.id(),
  reference: col.internal(text('reference')),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  contactEmail: col.email('contact_email', { erase: 'anonymise' }),
  donorName: col.personal(text('donor_name'), { erase: 'anonymise' }),
  companyId: col.internal(text('company_id')),
  organisationName: col.internal(text('organisation_name')),
  amountMinor: col.minor('amount_minor').notNull(),
  currency: col.currency('currency').notNull(),
  fundId: col.ref('fundraising_funds'),
  campaignId: col.internal(text('campaign_id')),
  productionId: col.internal(text('production_id')),
  channel: col.internal(text('channel', { enum: CHANNELS }).notNull()),
  howReceived: col.internal(text('how_received', { enum: HOW_RECEIVED })),
  receivedOn: col.localDate('received_on'),
  state: col.internal(text('state', { enum: DONATION_STATES }).notNull().default('pending')),
  refundedMinor: col.minor('refunded_minor').notNull().default(0),
  intentId: col.ref('payments_intents', { nullable: true }),
  partId: col.internal(text('part_id')),
  rodeWith: col.internal(text('rode_with')),
  acknowledgeAs: col.public(text('acknowledge_as'), { erase: 'anonymise' }),
  showAmount: col.internal(integer('show_amount', { mode: 'boolean' }).default(false), { erase: 'clear' }),
  sdsStatus: col.internal(text('sds_status', { enum: SDS }).notNull().default('none')),
  message: col.freeText(text('message')),
  hasBenefit: col.internal(integer('has_benefit', { mode: 'boolean' }).notNull().default(false)),
  giftAid: col.internal(text('gift_aid', { enum: GIFT_AID }).notNull().default('none')),
  giftAidReason: col.internal(text('gift_aid_reason')),
  declarationId: col.internal(text('declaration_id')),
  // The thanks page's link (P4): its keyed hash only, never the token.
  linkHash: col.internal(text('link_hash')),
  // G6: the Add Gift Aid link a till or guest thanks email carries, single-use; its keyed hash only.
  giftAidLinkHash: col.internal(text('gift_aid_link_hash')),
  // The Gift Aid declaration given with a gift not yet paid for, as JSON: made only once it is received.
  giftAidDeclaring: col.personal(text('gift_aid_declaring'), { erase: 'clear' }),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  postingId: col.internal(text('posting_id')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gdn',
  realm: 'audience',
  subject: { account: 'account_id', unlinked: 'staff' },
  retention: 'fundraising.retention.donations',
  extra: t => [
    uniqueIndex('fundraising_donations_reference').on(t.reference).where(sql`reference IS NOT NULL`),
    uniqueIndex('fundraising_donations_part').on(t.partId).where(sql`part_id IS NOT NULL`),
    uniqueIndex('fundraising_donations_link').on(t.linkHash).where(sql`link_hash IS NOT NULL`),
    uniqueIndex('fundraising_donations_gift_aid_link').on(t.giftAidLinkHash).where(sql`gift_aid_link_hash IS NOT NULL`),
    index('fundraising_donations_account').on(t.accountId, t.receivedOn),
    index('fundraising_donations_email').on(t.contactEmail),
    index('fundraising_donations_campaign').on(t.campaignId, t.state),
    index('fundraising_donations_fund').on(t.fundId, t.receivedOn),
    index('fundraising_donations_intent').on(t.intentId),
    check('fundraising_donations_amount', sql`${t.amountMinor} > 0`),
    check('fundraising_donations_refunded', sql`${t.refundedMinor} >= 0 AND ${t.refundedMinor} <= ${t.amountMinor}`),
    check('fundraising_donations_channel', sql`${t.channel} IN (${inList(CHANNELS)})`),
    check('fundraising_donations_how', sql`${t.howReceived} IS NULL OR ${t.howReceived} IN (${inList(HOW_RECEIVED)})`),
    check('fundraising_donations_recorded', sql`${t.channel} <> 'recorded' OR ${t.howReceived} IS NOT NULL`),
    check('fundraising_donations_state', sql`${t.state} IN (${inList(DONATION_STATES)})`),
    check('fundraising_donations_received', sql`${t.state} NOT IN ('received', 'refunded') OR (${t.receivedOn} IS NOT NULL AND ${t.reference} IS NOT NULL)`),
    check('fundraising_donations_gift_aid', sql`${t.giftAid} IN (${inList(GIFT_AID)})`),
    check('fundraising_donations_sds', sql`${t.sdsStatus} IN (${inList(SDS)})`),
    check('fundraising_donations_acknowledge', sql`${t.acknowledgeAs} IS NULL OR length(${t.acknowledgeAs}) <= 60`),
    check('fundraising_donations_message', sql`${t.message} IS NULL OR length(${t.message}) <= 500`),
  ],
})

// HMRC needs the declaration for as long as a claim on it may be checked (rule E2).
const kept = { erase: 'retain', until: 'fundraising.retention.gift-aid', reason: 'fundraising.retain.gift-aid' } as const

/** A Gift Aid declaration (G1, G7): never edited; a new name or address supersedes it. */
export const declarations = defineTable('fundraising_declarations', {
  id: col.id(),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias', nullable: true }),
  contactEmail: col.email('contact_email', kept),
  title: col.personal(text('title'), kept),
  firstName: col.personal(text('first_name'), kept),
  lastName: col.personal(text('last_name'), kept),
  house: col.personal(text('house'), kept),
  postcode: col.personal(text('postcode'), kept),
  address: col.personal(text('address'), kept),
  overseas: col.internal(integer('overseas', { mode: 'boolean' }).notNull().default(false)),
  kind: col.internal(text('kind', { enum: DECLARATION_KINDS }).notNull()),
  donationId: col.ref('fundraising_donations', { nullable: true }),
  coversFrom: col.localDate('covers_from').notNull(),
  madeOn: col.localDate('made_on').notNull(),
  method: col.internal(text('method', { enum: DECLARATION_METHODS }).notNull()),
  // The version of the declaration policy the donor was shown (G9).
  wordingVersionId: col.ref('core_policy_versions'),
  evidenceFileId: col.ref('core_files', { nullable: true }),
  recordSentAt: col.timestamp('record_sent_at'),
  supersedesId: col.ref('fundraising_declarations', { nullable: true }),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  id: 'gdc',
  realm: 'audience',
  subject: { account: 'account_id', unlinked: 'staff' },
  appendOnly: true,
  extra: t => [
    uniqueIndex('fundraising_declarations_donation').on(t.donationId).where(sql`donation_id IS NOT NULL`),
    index('fundraising_declarations_account').on(t.accountId, t.coversFrom),
    index('fundraising_declarations_email').on(t.contactEmail),
    check('fundraising_declarations_kind', sql`${t.kind} IN (${inList(DECLARATION_KINDS)})`),
    check('fundraising_declarations_method', sql`${t.method} IN (${inList(DECLARATION_METHODS)})`),
    check('fundraising_declarations_single', sql`${t.kind} <> 'single' OR ${t.donationId} IS NOT NULL`),
    check('fundraising_declarations_title', sql`${t.title} IS NULL OR length(${t.title}) <= 4`),
    check('fundraising_declarations_names', sql`(${t.firstName} IS NULL OR length(${t.firstName}) <= 35) AND (${t.lastName} IS NULL OR length(${t.lastName}) <= 35)`),
  ],
})

/** The one ending of a declaration (G7, G8): gifts received on or after `ends_on` are not covered. */
export const declarationEnds = defineTable('fundraising_declaration_ends', {
  declarationId: col.ref('fundraising_declarations').primaryKey(),
  endsOn: col.localDate('ends_on').notNull(),
  reason: col.internal(text('reason', { enum: ENDING_REASONS }).notNull()),
  recordedBy: col.account('recorded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
}, {
  realm: 'audience',
  subject: { via: 'declaration_id' },
  appendOnly: true,
  extra: t => [
    check('fundraising_declaration_ends_reason', sql`${t.reason} IN (${inList(ENDING_REASONS)})`),
  ],
})

/** A Gift Aid claim to HMRC (C1 to C6). Its schedule is built on download and never stored. */
export const claims = defineTable('fundraising_claims', {
  id: col.id(),
  number: col.internal(integer('number').notNull()),
  state: col.internal(text('state', { enum: CLAIM_STATES }).notNull().default('draft')),
  upTo: col.localDate('up_to').notNull(),
  // The current rate while draft; fixed when made ready (C4).
  ratePercent: col.internal(integer('rate_percent').notNull()),
  lineCount: col.internal(integer('line_count').notNull().default(0)),
  donationsMinor: col.minor('donations_minor').notNull().default(0),
  claimedMinor: col.minor('claimed_minor').notNull().default(0),
  currency: col.currency('currency').notNull(),
  readyBy: col.account('ready_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  hmrcReference: col.internal(text('hmrc_reference')),
  submittedOn: col.localDate('submitted_on'),
  submittedBy: col.account('submitted_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  paidOn: col.localDate('paid_on'),
  paidMinor: col.minor('paid_minor'),
  note: col.internal(text('note')),
  // SD5, SD6: the one tax year of small donations this claim tops up, and how its figure was reached.
  sdsTaxYear: col.internal(text('sds_tax_year')),
  sdsEligibleMinor: col.minor('sds_eligible_minor').notNull().default(0),
  // Each community building's share of those gifts, as JSON [{ spaceId, eligibleMinor }].
  sdsBuildings: col.internal(text('sds_buildings').notNull().default('[]')),
  sdsCapMinor: col.minor('sds_cap_minor').notNull().default(0),
  sdsMatchingMinor: col.minor('sds_matching_minor').notNull().default(0),
  sdsEarlierMinor: col.minor('sds_earlier_minor').notNull().default(0),
  sdsDeductedMinor: col.minor('sds_deducted_minor').notNull().default(0),
  sdsTotalMinor: col.minor('sds_total_minor').notNull().default(0),
  sdsTopupMinor: col.minor('sds_topup_minor').notNull().default(0),
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias' }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gcl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('fundraising_claims_number').on(t.number),
    // C1: one claim being prepared at a time.
    uniqueIndex('fundraising_claims_one_open').on(sql`(1)`).where(sql`state IN ('draft', 'ready')`),
    check('fundraising_claims_state', sql`${t.state} IN (${inList(CLAIM_STATES)})`),
    check('fundraising_claims_lines', sql`${t.lineCount} BETWEEN 0 AND 1000`),
    check('fundraising_claims_submitted', sql`${t.state} NOT IN ('submitted', 'paid') OR (${t.hmrcReference} IS NOT NULL AND ${t.submittedOn} IS NOT NULL)`),
    check('fundraising_claims_paid', sql`${t.state} <> 'paid' OR (${t.paidOn} IS NOT NULL AND ${t.paidMinor} IS NOT NULL)`),
    check('fundraising_claims_note', sql`${t.note} IS NULL OR length(${t.note}) <= 500`),
  ],
})

/**
 * What a claim holds: a gift once (kind claim), and a gift refunded after it was claimed, once per
 * later claim (kind adjustment, negative). Cancelling a claim deletes its lines, so the indexes free them.
 */
export const claimLines = defineTable('fundraising_claim_lines', {
  claimId: col.ref('fundraising_claims'),
  donationId: col.ref('fundraising_donations'),
  kind: col.internal(text('kind', { enum: CLAIM_LINE_KINDS }).notNull()),
  amountMinor: col.minor('amount_minor').notNull(),
  taxMinor: col.minor('tax_minor').notNull(),
  // The schedule row an aggregated small gift falls in (C2); null for a row of its own.
  aggregate: col.internal(integer('aggregate')),
  declarationId: col.ref('fundraising_declarations'),
  createdAt: col.createdAt(),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('fundraising_claim_lines_claimed_once').on(t.donationId).where(sql`kind = 'claim'`),
    uniqueIndex('fundraising_claim_lines_once_per_claim').on(t.claimId, t.donationId, t.kind),
    index('fundraising_claim_lines_claim').on(t.claimId, t.kind),
    check('fundraising_claim_lines_kind', sql`${t.kind} IN (${inList(CLAIM_LINE_KINDS)})`),
    check('fundraising_claim_lines_sign', sql`(${t.kind} = 'claim' AND ${t.amountMinor} > 0 AND ${t.taxMinor} >= 0) OR (${t.kind} = 'adjustment' AND ${t.amountMinor} < 0 AND ${t.taxMinor} <= 0)`),
  ],
})

/** A declaration kept after its donor was erased (E2), until the retention sweep anonymises it. */
export const declarationErasures = defineTable('fundraising_declaration_erasures', {
  declarationId: col.ref('fundraising_declarations').primaryKey(),
  createdAt: col.createdAt(),
}, {
  realm: 'audience',
  subject: { via: 'declaration_id' },
})

/** A sponsorship's term (part 2, Sponsorships). A renewal is a new row, so each term keeps what was agreed. */
export const sponsorships = defineTable('fundraising_sponsorships', {
  id: col.id(),
  companyId: col.internal(text('company_id')),
  sponsorName: col.public(text('sponsor_name').notNull()),
  contactName: col.personal(text('contact_name'), { erase: 'anonymise' }),
  contactEmail: col.email('contact_email', { erase: 'anonymise' }),
  levelTermId: col.ref('core_terms', { nullable: true }),
  covers: col.internal(text('covers', { enum: COVERS }).notNull()),
  seasonId: col.internal(text('season_id')),
  productionId: col.internal(text('production_id')),
  amountMinor: col.minor('amount_minor').notNull(),
  inKind: col.internal(text('in_kind')),
  currency: col.currency('currency').notNull(),
  startsOn: col.localDate('starts_on').notNull(),
  endsOn: col.localDate('ends_on').notNull(),
  state: col.internal(text('state', { enum: SPONSORSHIP_STATES }).notNull().default('proposed')),
  renewalOfId: col.ref('fundraising_sponsorships', { nullable: true }),
  invoiceId: col.internal(text('invoice_id')),
  receivedMinor: col.minor('received_minor').notNull().default(0),
  acknowledge: col.internal(integer('acknowledge', { mode: 'boolean' }).notNull().default(true)),
  logoFileId: col.ref('core_files', { nullable: true }),
  link: col.public(text('link')),
  lookedAfterBy: col.account('looked_after_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  note: col.freeText(text('note')),
  // Why it was withdrawn, written with the withdrawal and never changed after.
  withdrawReason: col.freeText(text('withdraw_reason')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gsp',
  realm: 'operational',
  subject: { email: 'contact_email' },
  retention: 'fundraising.retention.sponsorships',
  extra: t => [
    index('fundraising_sponsorships_state').on(t.state, t.endsOn),
    index('fundraising_sponsorships_production').on(t.productionId),
    index('fundraising_sponsorships_email').on(t.contactEmail),
    uniqueIndex('fundraising_sponsorships_renewal').on(t.renewalOfId).where(sql`renewal_of_id IS NOT NULL AND state <> 'withdrawn'`),
    check('fundraising_sponsorships_state', sql`${t.state} IN (${inList(SPONSORSHIP_STATES)})`),
    check('fundraising_sponsorships_covers', sql`${t.covers} IN (${inList(COVERS)})`),
    check('fundraising_sponsorships_season', sql`${t.covers} <> 'season' OR ${t.seasonId} IS NOT NULL`),
    check('fundraising_sponsorships_production_set', sql`${t.covers} <> 'production' OR ${t.productionId} IS NOT NULL`),
    check('fundraising_sponsorships_amount', sql`${t.amountMinor} >= 0 AND ${t.receivedMinor} >= 0`),
    check('fundraising_sponsorships_term', sql`${t.endsOn} > ${t.startsOn}`),
    check('fundraising_sponsorships_name', sql`length(${t.sponsorName}) BETWEEN 1 AND 120`),
    check('fundraising_sponsorships_link', sql`${t.link} IS NULL OR ${t.link} LIKE 'https://%'`),
  ],
})

/** What a sponsorship gives the sponsor (S1): a checklist, each ticked when delivered. */
export const sponsorshipBenefits = defineTable('fundraising_sponsorship_benefits', {
  id: col.id(),
  sponsorshipId: col.ref('fundraising_sponsorships'),
  kindTermId: col.ref('core_terms'),
  detail: col.internal(text('detail')),
  quantity: col.internal(integer('quantity').notNull().default(1)),
  dueOn: col.localDate('due_on'),
  deliveredAt: col.timestamp('delivered_at'),
  deliveredBy: col.account('delivered_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'gsb',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('fundraising_sponsorship_benefits_sponsorship').on(t.sponsorshipId),
    check('fundraising_sponsorship_benefits_quantity', sql`${t.quantity} > 0`),
    check('fundraising_sponsorship_benefits_detail', sql`${t.detail} IS NULL OR length(${t.detail}) <= 200`),
  ],
})

/**
 * A counted collection (part 2, Small donations). With beneficiary_name it is cash held for another
 * charity (SD8): never banked, posted or counted, only handed over.
 */
export const collections = defineTable('fundraising_collections', {
  id: col.id(),
  collectedOn: col.localDate('collected_on').notNull(),
  performanceId: col.internal(text('performance_id')),
  spaceId: col.internal(text('space_id')),
  fundId: col.ref('fundraising_funds', { nullable: true }),
  totalMinor: col.minor('total_minor').notNull(),
  overLimitMinor: col.minor('over_limit_minor').notNull().default(0),
  currency: col.currency('currency').notNull(),
  countedBy: col.account('counted_by_id', { role: 'actor', onMerge: 'alias' }),
  // SD3: the second counter confirms the count themselves, so it is empty until they do.
  checkedBy: col.account('checked_by_id', { role: 'actor', onMerge: 'alias', nullable: true }),
  checkedAt: col.timestamp('checked_at'),
  bankedOn: col.localDate('banked_on'),
  donationId: col.ref('fundraising_donations', { nullable: true }),
  beneficiaryName: col.internal(text('beneficiary_name')),
  handedOverOn: col.localDate('handed_over_on'),
  createdAt: col.createdAt(),
}, {
  id: 'gco',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('fundraising_collections_collected').on(t.collectedOn),
    check('fundraising_collections_total', sql`${t.totalMinor} >= 0 AND ${t.overLimitMinor} >= 0 AND ${t.overLimitMinor} <= ${t.totalMinor}`),
    check('fundraising_collections_for', sql`(${t.beneficiaryName} IS NULL) <> (${t.fundId} IS NULL)`),
    check('fundraising_collections_beneficiary', sql`${t.beneficiaryName} IS NULL OR length(${t.beneficiaryName}) BETWEEN 1 AND 120`),
    check('fundraising_collections_handed', sql`${t.handedOverOn} IS NULL OR (${t.beneficiaryName} IS NOT NULL AND ${t.checkedBy} IS NOT NULL)`),
    check('fundraising_collections_banked', sql`${t.bankedOn} IS NULL OR ${t.beneficiaryName} IS NULL`),
    check('fundraising_collections_counters', sql`${t.checkedBy} IS NULL OR ${t.checkedBy} <> ${t.countedBy}`),
  ],
})

export const tables = { funds, campaigns, donations, declarations, declarationEnds, declarationErasures, claims, claimLines, sponsorships, sponsorshipBenefits, collections, grantApplications, grantReports, companyMoves }
