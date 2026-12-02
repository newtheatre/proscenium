// Budgets and claims (third round, spec 8), part 2: the plan. A budget's lines carry the amounts set on
// them (append-only), and nothing holds a spent total: spend is read from Finance through the budget
// line each ledger entry carries. Requests, claims and funding awards add their tables with their stories.
import { integer, text, check, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { col, defineTable } from '#kit/db'
import { companyMoves } from './company-moves'

/** What money is spent on, each mapped to an expense account given to Budgets. */
export const categories = defineTable('budgets_categories', {
  id: col.id(),
  slug: col.internal(text('slug').notNull()),
  name: col.internal(text('name').notNull()),
  description: col.internal(text('description').notNull().default('')),
  // A Finance expense account given to budgets; null posts to budgets.expenses.
  accountId: col.internal(text('account_id')),
  sortOrder: col.internal(integer('sort_order').notNull()),
  archivedAt: col.timestamp('archived_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'bct',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('budgets_categories_slug').on(t.slug),
    uniqueIndex('budgets_categories_name').on(t.name).where(sql`archived_at IS NULL`),
    check('budgets_categories_name_length', sql`length(${t.name}) BETWEEN 1 AND 60`),
    check('budgets_categories_description_length', sql`length(${t.description}) <= 300`),
  ],
})

/** A budget: for a production, a department and finance year, a season, or a general purpose. */
export const budgets = defineTable('budgets_budgets', {
  id: col.id(),
  name: col.internal(text('name').notNull()),
  scope: col.internal(text('scope', { enum: ['production', 'department', 'season', 'general'] }).notNull()),
  productionId: col.ref('core_productions', { nullable: true }),
  seasonId: col.ref('core_seasons', { nullable: true }),
  departmentTermId: col.ref('core_terms', { nullable: true }),
  yearStartsOn: col.localDate('year_starts_on').notNull(),
  // The line of a larger budget this one is funded from.
  parentLineId: col.internal(text('parent_line_id')),
  currency: col.currency('currency').notNull(),
  state: col.internal(text('state', { enum: ['draft', 'proposed', 'approved', 'closed'] }).notNull().default('draft')),
  proposedBy: col.account('proposed_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  // The latest note from sending back or reopening; the audit keeps that it happened.
  note: col.internal(text('note')),
  approvedBy: col.account('approved_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  approvedAt: col.timestamp('approved_at'),
  closedAt: col.timestamp('closed_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'bgt',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    check('budgets_budgets_name_length', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('budgets_budgets_scope', sql`${t.scope} IN ('production', 'department', 'season', 'general')`),
    check('budgets_budgets_note', sql`${t.note} IS NULL OR length(${t.note}) <= 300`),
    check('budgets_budgets_state', sql`${t.state} IN ('draft', 'proposed', 'approved', 'closed')`),
    check('budgets_budgets_scope_ref', sql`(${t.scope} = 'production') = (${t.productionId} IS NOT NULL) AND (${t.scope} = 'season') = (${t.seasonId} IS NOT NULL) AND (${t.scope} = 'department') = (${t.departmentTermId} IS NOT NULL)`),
    // One live budget per production, per season, and per department and year.
    uniqueIndex('budgets_budgets_production').on(t.productionId).where(sql`production_id IS NOT NULL AND state <> 'closed'`),
    uniqueIndex('budgets_budgets_season').on(t.seasonId).where(sql`season_id IS NOT NULL AND state <> 'closed'`),
    uniqueIndex('budgets_budgets_department').on(t.departmentTermId, t.yearStartsOn).where(sql`department_term_id IS NOT NULL AND state <> 'closed'`),
    index('budgets_budgets_year').on(t.yearStartsOn),
    index('budgets_budgets_parent').on(t.parentLineId),
  ],
})

/** One line of a budget; its id is what ledger entries carry as budget_line_id. */
export const lines = defineTable('budgets_lines', {
  id: col.id(),
  budgetId: col.ref('budgets_budgets'),
  name: col.internal(text('name').notNull()),
  kind: col.internal(text('kind', { enum: ['expense', 'income'] }).notNull()),
  categoryId: col.ref('budgets_categories', { nullable: true }),
  sortOrder: col.internal(integer('sort_order').notNull()),
  archivedAt: col.timestamp('archived_at'),
  // When its holders were told it went over budget (BC-34); cleared once it is back within it.
  overNotifiedAt: col.timestamp('over_notified_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'bgl',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    uniqueIndex('budgets_lines_name').on(t.budgetId, t.name).where(sql`archived_at IS NULL`),
    index('budgets_lines_budget').on(t.budgetId, t.sortOrder),
    check('budgets_lines_name_length', sql`length(${t.name}) BETWEEN 1 AND 80`),
    check('budgets_lines_kind', sql`${t.kind} IN ('expense', 'income')`),
    check('budgets_lines_category', sql`${t.kind} = 'income' OR ${t.categoryId} IS NOT NULL`),
  ],
})

/** An amount set on a line: drafts change freely before approval, approved ones only by a revision. */
export const lineAmounts = defineTable('budgets_line_amounts', {
  id: col.id(),
  lineId: col.ref('budgets_lines'),
  amountMinor: col.minor('amount_minor').notNull(),
  stage: col.internal(text('stage', { enum: ['draft', 'approved'] }).notNull()),
  reason: col.internal(text('reason')),
  setBy: col.account('set_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  setAt: col.timestamp('set_at').notNull(),
}, {
  id: 'bga',
  realm: 'operational',
  subject: 'none',
  appendOnly: true,
  extra: t => [
    index('budgets_line_amounts_line').on(t.lineId, t.stage, t.setAt),
    check('budgets_line_amounts_amount', sql`${t.amountMinor} >= 0`),
    check('budgets_line_amounts_stage', sql`${t.stage} IN ('draft', 'approved')`),
    check('budgets_line_amounts_reason', sql`${t.reason} IS NULL OR length(${t.reason}) <= 200`),
  ],
})

/** Which Finance accounts an income line reads, by system key. */
export const lineSources = defineTable('budgets_line_sources', {
  lineId: col.ref('budgets_lines'),
  accountKey: col.internal(text('account_key').notNull()),
}, {
  realm: 'operational',
  subject: 'none',
  extra: t => [primaryKey({ columns: [t.lineId, t.accountKey] })],
})

/** A budget's holders (BC-14): who approves spending on its lines, read as the fact budgets.holder-of. */
export const holders = defineTable('budgets_holders', {
  budgetId: col.ref('budgets_budgets'),
  accountId: col.account('account_id', { role: 'subject', onMerge: 'alias' }),
  addedBy: col.account('added_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  addedAt: col.timestamp('added_at').notNull(),
}, {
  realm: 'operational',
  subject: 'account_id',
  extra: t => [primaryKey({ columns: [t.budgetId, t.accountId] }), index('budgets_holders_account').on(t.accountId)],
})

export const REQUEST_STATES = ['requested', 'approved', 'declined', 'withdrawn', 'fulfilled', 'lapsed'] as const

/** Asking to spend on a line before spending (BC-15): once approved, it counts as committed until it is fulfilled or lapses. */
export const requests = defineTable('budgets_spending_requests', {
  id: col.id(),
  // Null for a request a module made, such as a licence fee, and once retention has passed.
  requestedBy: col.account('requested_by', { role: 'subject', onMerge: 'alias', nullable: true }),
  lineId: col.ref('budgets_lines'),
  amountMinor: col.minor('amount_minor').notNull(),
  description: col.freeText(text('description').notNull()),
  neededBy: col.localDate('needed_by'),
  state: col.internal(text('state', { enum: REQUEST_STATES }).notNull()),
  decidedBy: col.account('decided_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  decidedAt: col.timestamp('decided_at'),
  chasedAt: col.timestamp('chased_at'),
  // Seen by the requester; required when declining.
  decisionNote: col.freeText(text('decision_note')),
  fulfilledMinor: col.minor('fulfilled_minor').notNull().default(0),
  lapsesOn: col.localDate('lapses_on'),
  sourceModule: col.internal(text('source_module')),
  sourceType: col.internal(text('source_type')),
  sourceId: col.internal(text('source_id')),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'bgr',
  realm: 'members',
  subject: { account: 'requested_by', unlinked: 'staff' },
  // Counted from the decision by the module's daily task.
  retention: 'budgets.retention.requests',
  extra: t => [
    index('budgets_spending_requests_line').on(t.lineId, t.state),
    index('budgets_spending_requests_by').on(t.requestedBy, t.createdAt),
    index('budgets_spending_requests_state').on(t.state, t.createdAt),
    uniqueIndex('budgets_spending_requests_source').on(t.sourceModule, t.sourceType, t.sourceId).where(sql`source_id IS NOT NULL`),
    check('budgets_spending_requests_amount', sql`${t.amountMinor} > 0`),
    check('budgets_spending_requests_fulfilled', sql`${t.fulfilledMinor} BETWEEN 0 AND ${t.amountMinor}`),
    check('budgets_spending_requests_description', sql`length(${t.description}) <= 500`),
    check('budgets_spending_requests_note', sql`${t.decisionNote} IS NULL OR length(${t.decisionNote}) <= 500`),
    check('budgets_spending_requests_state', sql`${t.state} IN ('requested', 'approved', 'declined', 'withdrawn', 'fulfilled', 'lapsed')`),
    check('budgets_spending_requests_declined', sql`${t.state} <> 'declined' OR ${t.decisionNote} IS NOT NULL`),
    check('budgets_spending_requests_source', sql`(${t.sourceModule} IS NULL) = (${t.sourceId} IS NULL) AND (${t.sourceType} IS NULL) = (${t.sourceId} IS NULL)`),
  ],
})

export const CLAIM_STATES = ['draft', 'submitted', 'returned', 'approved', 'declined', 'withdrawn', 'voided', 'paid'] as const
export const PAY_ROUTES = ['bank-transfer', 'parent-body', 'cash', 'cheque'] as const
export const CLAIM_ACTIONS = ['submitted', 'returned', 'resubmitted', 'approved', 'declined', 'withdrawn', 'voided', 'paid', 'payment-reversed'] as const

// A claim is a financial record: its claimant's words stay while the accounts may be asked for.
const kept = { erase: 'retain', until: 'budgets.retention.claims', reason: 'budgets.retention.financial-record' } as const

/** An expense claim (BC-19 on): numbered when first submitted; its content is fixed once submitted. */
export const claims = defineTable('budgets_claims', {
  id: col.id(),
  // "2026-0042": the finance year and a counter; null while a draft.
  number: col.internal(text('number')),
  // Null once anonymised at the end of retention.
  claimantId: col.account('claimant_id', { role: 'subject', onMerge: 'move', reason: 'The surviving account is owed the money', nullable: true }),
  requestId: col.ref('budgets_spending_requests', { nullable: true }),
  // A claim against a funding award (BC-39, BC-40); a lump sum's claim has no claimant.
  awardId: col.ref('budgets_awards', { nullable: true }),
  title: col.freeText(text('title').notNull(), kept),
  state: col.internal(text('state', { enum: CLAIM_STATES }).notNull().default('draft')),
  currency: col.currency('currency').notNull(),
  totalMinor: col.minor('total_minor').notNull().default(0),
  approvedMinor: col.minor('approved_minor'),
  paidMinor: col.minor('paid_minor').notNull().default(0),
  // What this claim's approval added to its request's fulfilled amount, capped there; voiding takes back exactly this.
  fulfilledMinor: col.minor('fulfilled_minor').notNull().default(0),
  payRoute: col.internal(text('pay_route', { enum: PAY_ROUTES }).notNull()),
  declaredAt: col.timestamp('declared_at'),
  submittedAt: col.timestamp('submitted_at'),
  decidedAt: col.timestamp('decided_at'),
  // Who gave the first of two approvals above budgets.claims.second-approval-above (C4); null otherwise.
  firstApprovedBy: col.account('first_approved_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  // When its approvers were last reminded it waits on them (budgets.reminders.approver-after).
  chasedAt: col.timestamp('chased_at'),
  expensePostingId: col.internal(text('expense_posting_id')),
  version: col.internal(integer('version').notNull().default(0)),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'ecl',
  realm: 'members',
  subject: { account: 'claimant_id', unlinked: 'staff' },
  retention: 'budgets.retention.claims',
  extra: t => [
    uniqueIndex('budgets_claims_number').on(t.number).where(sql`number IS NOT NULL`),
    uniqueIndex('budgets_claims_posting').on(t.expensePostingId).where(sql`expense_posting_id IS NOT NULL`),
    index('budgets_claims_claimant').on(t.claimantId, t.createdAt),
    index('budgets_claims_state').on(t.state, t.submittedAt),
    index('budgets_claims_request').on(t.requestId),
    index('budgets_claims_award').on(t.awardId),
    check('budgets_claims_state', sql`${t.state} IN ('draft', 'submitted', 'returned', 'approved', 'declined', 'withdrawn', 'voided', 'paid')`),
    check('budgets_claims_route', sql`${t.payRoute} IN ('bank-transfer', 'parent-body', 'cash', 'cheque')`),
    check('budgets_claims_title', sql`length(${t.title}) <= 80`),
    check('budgets_claims_total', sql`${t.totalMinor} >= 0`),
    check('budgets_claims_paid', sql`${t.paidMinor} >= 0 AND ${t.paidMinor} <= coalesce(${t.approvedMinor}, 0)`),
    check('budgets_claims_numbered', sql`${t.state} IN ('draft', 'withdrawn') OR ${t.number} IS NOT NULL`),
  ],
})

/** One purchase on a claim; it owns the receipts in the file slot budgets.receipt. */
export const claimItems = defineTable('budgets_claim_items', {
  id: col.id(),
  claimId: col.ref('budgets_claims'),
  spentOn: col.localDate('spent_on').notNull(),
  description: col.freeText(text('description').notNull(), kept),
  supplier: col.internal(text('supplier')),
  amountMinor: col.minor('amount_minor').notNull(),
  // The claimant suggests; the approver confirms.
  lineId: col.ref('budgets_lines', { nullable: true }),
  categoryId: col.ref('budgets_categories', { nullable: true }),
  noReceiptReason: col.freeText(text('no_receipt_reason'), kept),
  approvedMinor: col.minor('approved_minor'),
  partReason: col.freeText(text('part_reason'), kept),
  // BC-45: a code from finance_tax_codes and the VAT within the amount; none for a theatre not registered.
  taxCode: col.internal(text('tax_code').notNull().default('none')),
  taxMinor: col.minor('tax_minor').notNull().default(0),
  sortOrder: col.internal(integer('sort_order').notNull()),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'eci',
  realm: 'members',
  subject: { via: 'claim_id' },
  extra: t => [
    index('budgets_claim_items_claim').on(t.claimId, t.sortOrder),
    index('budgets_claim_items_line').on(t.lineId),
    check('budgets_claim_items_amount', sql`${t.amountMinor} > 0`),
    check('budgets_claim_items_approved', sql`${t.approvedMinor} IS NULL OR ${t.approvedMinor} BETWEEN 0 AND ${t.amountMinor}`),
    check('budgets_claim_items_part', sql`${t.approvedMinor} IS NULL OR ${t.approvedMinor} = ${t.amountMinor} OR ${t.partReason} IS NOT NULL`),
    check('budgets_claim_items_description', sql`length(${t.description}) <= 200`),
    check('budgets_claim_items_supplier', sql`${t.supplier} IS NULL OR length(${t.supplier}) <= 80`),
    check('budgets_claim_items_reason', sql`${t.noReceiptReason} IS NULL OR length(${t.noReceiptReason}) <= 300`),
    check('budgets_claim_items_part_reason', sql`${t.partReason} IS NULL OR length(${t.partReason}) <= 300`),
  ],
})

/** The decision log of a claim. */
export const claimEvents = defineTable('budgets_claim_events', {
  id: col.id(),
  claimId: col.ref('budgets_claims'),
  action: col.internal(text('action', { enum: CLAIM_ACTIONS }).notNull()),
  by: col.account('by', { role: 'actor', onMerge: 'alias', nullable: true }),
  at: col.timestamp('at').notNull(),
  amountMinor: col.minor('amount_minor'),
  // Seen by the claimant; required when returned, declined or voided.
  note: col.freeText(text('note'), kept),
  disbursementId: col.internal(text('disbursement_id')),
  postingId: col.internal(text('posting_id')),
}, {
  id: 'ece',
  realm: 'members',
  subject: { via: 'claim_id' },
  appendOnly: true,
  extra: t => [
    index('budgets_claim_events_claim').on(t.claimId, t.at),
    check('budgets_claim_events_action', sql`${t.action} IN ('submitted', 'returned', 'resubmitted', 'approved', 'declined', 'withdrawn', 'voided', 'paid', 'payment-reversed')`),
    check('budgets_claim_events_note', sql`${t.note} IS NULL OR length(${t.note}) <= 500`),
  ],
})

export const AWARD_STATES = ['draft', 'offered', 'accepted', 'declined', 'withdrawn', 'closed'] as const
export const PAID_AS = ['receipts', 'lump-sum'] as const

/** A funding award to a company or act from an expense line (BC-38): committed on the line once accepted. */
export const awards = defineTable('budgets_awards', {
  id: col.id(),
  productionId: col.ref('core_productions'),
  // An opaque Companies id, never joined: named through core.record-resolver.
  companyId: col.internal(text('company_id').notNull()),
  lineId: col.ref('budgets_lines'),
  title: col.internal(text('title').notNull()),
  amountMinor: col.minor('amount_minor').notNull(),
  // Approved on claims against it; what is left stays committed while it is accepted.
  claimedMinor: col.minor('claimed_minor').notNull().default(0),
  paidAs: col.internal(text('paid_as', { enum: PAID_AS }).notNull()),
  // What the money is for, shown to the company's contacts.
  conditions: col.internal(text('conditions')),
  state: col.internal(text('state', { enum: AWARD_STATES }).notNull().default('draft')),
  respondBy: col.localDate('respond_by'),
  // After it, what is unclaimed is released back to the line.
  claimBy: col.localDate('claim_by'),
  // Why it was withdrawn or declined, or how the company answered.
  note: col.internal(text('note')),
  // Who drafted it: offering needs a second person above the line's limit (C4).
  createdBy: col.account('created_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  offeredBy: col.account('offered_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  respondedBy: col.account('responded_by', { role: 'actor', onMerge: 'alias', nullable: true }),
  offeredAt: col.timestamp('offered_at'),
  respondedAt: col.timestamp('responded_at'),
  closedAt: col.timestamp('closed_at'),
  createdAt: col.createdAt(),
  updatedAt: col.updatedAt(),
}, {
  id: 'bfa',
  realm: 'operational',
  subject: 'none',
  extra: t => [
    index('budgets_awards_line').on(t.lineId, t.state),
    index('budgets_awards_production').on(t.productionId, t.state),
    index('budgets_awards_company').on(t.companyId, t.state),
    check('budgets_awards_amount', sql`${t.amountMinor} > 0`),
    check('budgets_awards_title', sql`length(${t.title}) BETWEEN 1 AND 80`),
    check('budgets_awards_conditions', sql`${t.conditions} IS NULL OR length(${t.conditions}) <= 2000`),
    check('budgets_awards_note', sql`${t.note} IS NULL OR length(${t.note}) <= 500`),
    check('budgets_awards_state', sql`${t.state} IN ('draft', 'offered', 'accepted', 'declined', 'withdrawn', 'closed')`),
    check('budgets_awards_paid_as', sql`${t.paidAs} IN ('receipts', 'lump-sum')`),
    check('budgets_awards_withdrawn', sql`${t.state} <> 'withdrawn' OR ${t.note} IS NOT NULL`),
  ],
})

/** The next claim number in each finance year, raised in the batch that numbers a claim. */
export const counters = defineTable('budgets_counters', {
  yearStartsOn: col.localDate('year_starts_on').primaryKey(),
  nextNumber: col.internal(integer('next_number').notNull()),
}, {
  realm: 'system',
  subject: 'none',
})

export const tables = { categories, budgets, lines, lineAmounts, lineSources, holders, requests, claims, claimItems, claimEvents, awards, counters, companyMoves }
