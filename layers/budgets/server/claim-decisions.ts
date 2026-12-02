// Deciding a claim (BC-21 to BC-27; rules C1 to C5). Approval is per claim: each holder approves the
// items on the budgets they hold, and the approval that leaves no item undecided posts the expense in
// the same unit, unless the claim is above the second-approval threshold and still needs a second
// person. Returning, declining and voiding each carry a note the claimant sees.
import { all, can, first, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabel, holdersOf, notify } from '#modules/core'
import { postEntries, reversePosting, type EntryInput } from '#modules/finance'
import { budgetLines, leftAfterPending, requireBudget, requireLine } from './budgets'
import { say } from './say'
import { budgetsOf, changed, COLUMNS, heldBudgets, isClaimant, itemsOf, logEvent, marksOf, type Claim, type Item } from './claims'
import { coverOf, pendingOn } from './pending'
import { formatMoney } from './money'
import { approvedVat } from './claim-vat'

/** Where a claimant opens their claim: the members' area, or My account for a claim against an award (BC-39). */
export const claimLink = (claim: Pick<Claim, 'id' | 'awardId'>): string => claim.awardId ? `/account/funding/claims/${claim.id}` : `/members/expenses/claims/${claim.id}`

export interface ItemDecision {
  id: string
  lineId: string
  categoryId?: string | null
  approvedMinor: number
  partReason?: string | null
}

/** C1: never your own claim, nor one fulfilling a request you made. The Owner is not exempt. */
async function notOwn(actor: Actor, claim: Claim): Promise<void> {
  if (await isClaimant(claim, actor)) refuse('budgets.claim.own', 'This is your own claim, so someone else decides it.', { status: 403, remedy: 'Ask another holder of the budget, or the treasurer.' })
  if (claim.requestId && actor.accountId) {
    const asked = await first(`SELECT 1 FROM budgets_spending_requests WHERE id = ?1 AND requested_by IN (${accountScopeSql('?2')})`, claim.requestId, actor.accountId)
    if (asked) refuse('budgets.claim.own', 'You asked for the money this claim spends, so someone else decides it.', { status: 403 })
  }
}

function submitted(claim: Claim): void {
  if (claim.state !== 'submitted') refuse('budgets.claim.state', `This claim is ${claim.state}; only a submitted claim can be decided.`, { status: 409 })
}

/** An approver of at least one of the claim's budgets. */
async function requireApprover(actor: Actor, claim: Claim, items: readonly Item[]): Promise<{ any: boolean, held: Set<string> }> {
  const authority = await heldBudgets(actor, budgetsOf(items), claim.awardId)
  if (!authority.held.size) refuse('budgets.claim.not-approver', claim.awardId ? 'Only whoever looks after funding awards decides a claim against one.' : 'Only a holder of a budget this claim charges, or the treasurer, decides it.', { status: 403 })
  return authority
}

/** How far over each line approving these amounts would take it, beyond what other claims and commitments already hold. */
async function overByLine(claim: Claim, decided: { lineId: string, amountMinor: number }[]): Promise<Map<string, number>> {
  // An award already holds its money on its line, and a claim against it never exceeds what is left (BC-39).
  if (claim.awardId) return new Map()
  const byLine = new Map<string, number>()
  for (const d of decided) byLine.set(d.lineId, (byLine.get(d.lineId) ?? 0) + d.amountMinor)
  const over = new Map<string, number>()
  const budgets = new Map<string, string>()
  for (const lineId of byLine.keys()) budgets.set(lineId, (await requireLine(lineId)).budget.id)
  for (const budgetId of new Set(budgets.values())) {
    const budget = await requireBudget(budgetId)
    const { lines } = await budgetLines(budget)
    const own = await pendingOn(budgetId)
    const others = await pendingOn(budgetId, claim.id)
    const covered = await coverOf(claim.id)
    for (const line of lines) {
      const asked = byLine.get(line.id)
      if (asked === undefined) continue
      // Pending counts this claim and committed its request: approving spends both.
      const ownPending = (own.get(line.id) ?? 0) - (others.get(line.id) ?? 0)
      const left = leftAfterPending(line.figures) + ownPending + Math.min(asked, covered.get(line.id) ?? 0)
      if (asked > left) over.set(line.id, asked - Math.max(0, left))
    }
  }
  return over
}

/** C4: the threshold above which a claim needs a second approver, or null when one is enough. */
async function secondAbove(): Promise<number | null> {
  return await useSetting('budgets.claims.second-approval-above') as number | null
}

/** Whether this person may give a claim's second approval: the treasurer, and not who gave the first. */
async function maySecond(actor: Actor, claim: Claim, any: boolean): Promise<boolean> {
  if (!claim.firstApprovedBy || !any || !actor.accountId) return false
  return !(await isClaimant({ claimantId: claim.firstApprovedBy }, actor))
}

/** What the approver may see before deciding: their items, how far over each line approving would go, and the marks. */
export async function reviewOf(actor: Actor, claim: Claim) {
  const items = await itemsOf(claim.id)
  const { any, held } = await heldBudgets(actor, budgetsOf(items), claim.awardId)
  const mine = items.filter(i => i.budgetId && held.has(i.budgetId) && i.approvedMinor === null)
  const over = claim.state === 'submitted' ? await overByLine(claim, mine.map(i => ({ lineId: i.lineId!, amountMinor: i.amountMinor }))) : new Map<string, number>()
  return {
    items,
    yours: mine.map(i => i.id),
    any,
    // Every item decided and above the threshold: waiting on a second approver (C4).
    awaitingSecond: claim.state === 'submitted' && !!claim.firstApprovedBy,
    mayApproveSecond: claim.state === 'submitted' && await maySecond(actor, claim, any),
    overMinor: [...over.values()].reduce((a, b) => a + b, 0),
    marks: await marksOf(claim, items),
  }
}

async function checkDecisions(claim: Claim, items: readonly Item[], decisions: readonly ItemDecision[], held: Set<string>): Promise<void> {
  for (const d of decisions) {
    const item = items.find(i => i.id === d.id)
    if (!item) refuse('core.not-found', 'There is no such item on this claim.', { status: 404 })
    if (d.approvedMinor > item!.amountMinor) refuse('budgets.claim.too-much', 'An item cannot be approved for more than it cost.', { status: 422, fields: { [`items.${d.id}.approvedMinor`]: 'budgets.claim.too-much' } })
    if (d.approvedMinor < item!.amountMinor && !d.partReason) refuse('budgets.claim.part-reason', 'Say why less than the receipt is approved.', { status: 422, fields: { [`items.${d.id}.partReason`]: 'budgets.claim.part-reason' } })
    const { budget, line } = await requireLine(d.lineId)
    if (budget.state !== 'approved' || line.kind !== 'expense' || line.archivedAt) refuse('budgets.claim.line', 'Choose a spending line of an approved budget.', { status: 422, fields: { [`items.${d.id}.lineId`]: 'budgets.claim.line' } })
    if (!held.has(budget.id) || (item!.budgetId && !held.has(item!.budgetId))) refuse('budgets.claim.not-approver', 'You may approve only items on budgets you hold.', { status: 403 })
  }
  // An approver decides every item still waiting on budgets they hold, so a claim is never left half decided by one person.
  const waiting = items.filter(i => i.approvedMinor === null && i.budgetId && held.has(i.budgetId))
  const missing = waiting.filter(i => !decisions.some(d => d.id === i.id))
  if (missing.length) refuse('budgets.claim.undecided', 'Decide every item on the budgets you hold.', { status: 422, fields: Object.fromEntries(missing.map(i => [`items.${i.id}.approvedMinor`, 'budgets.claim.undecided'])) })
}

/**
 * Approves the actor's items of a submitted claim (BC-22). Over budget only the treasurer approves
 * (C3). When no item is left undecided, the claim is approved and its expense posted (C5), unless it
 * is above the second-approval threshold: then it waits for the treasurer, someone else (C4).
 */
export async function approve(unit: UnitView, actor: Actor, claim: Claim, input: { version: number, items: ItemDecision[] }): Promise<{ state: 'approved' | 'submitted' }> {
  submitted(claim)
  await notOwn(actor, claim)
  const items = await itemsOf(claim.id)
  const { any, held } = await requireApprover(actor, claim, items)
  if (claim.firstApprovedBy) return approveSecond(unit, actor, claim, { items, version: input.version, any })
  await checkDecisions(claim, items, input.items, held)
  const over = await overByLine(claim, input.items.map(d => ({ lineId: d.lineId, amountMinor: d.approvedMinor })))
  const overMinor = [...over.values()].reduce((a, b) => a + b, 0)
  if (overMinor > 0 && !any) refuse('budgets.claim.over-budget', 'Approving this would take a line over budget, so the treasurer decides it.', { status: 409, detail: { overMinor: String(overMinor) }, remedy: 'Leave it for the treasurer, or send it back.' })

  const at = nowMs()
  for (const d of input.items) {
    unit.add({
      sql: `UPDATE budgets_claim_items SET line_id = ?, category_id = coalesce(?, category_id, (SELECT category_id FROM budgets_lines WHERE id = ?)), approved_minor = ?, part_reason = ?, updated_at = ?
            WHERE id = ? AND approved_minor IS NULL AND claim_id IN (SELECT id FROM budgets_claims WHERE id = ? AND state = 'submitted' AND version = ?)`,
      params: [d.lineId, d.categoryId ?? null, d.lineId, d.approvedMinor, d.approvedMinor < (items.find(i => i.id === d.id)!.amountMinor) ? d.partReason ?? null : null, at, d.id, claim.id, input.version],
    }).expect(1, changed())
  }
  const decided = items.map(i => ({ ...i, ...input.items.find(d => d.id === i.id) }))
  const done = decided.every(i => i.approvedMinor !== null && i.approvedMinor !== undefined)
  const amountMinor = input.items.reduce((sum, d) => sum + d.approvedMinor, 0)
  if (!done) {
    // A first holder's approval is logged and moves nothing; the version still turns, so a racing decision loses.
    unit.add({ sql: "UPDATE budgets_claims SET version = version + 1, updated_at = ? WHERE id = ? AND state = 'submitted' AND version = ?", params: [at, claim.id, input.version] }).expect(1, changed())
    logEvent(unit, claim.id, { action: 'approved', by: actor.accountId ?? null, at, amountMinor })
    unit.audit({ action: 'update', record: ['budgets.claim', claim.id], detail: { approvedMinor: amountMinor, partial: true } })
    return { state: 'submitted' }
  }
  const total = decided.reduce((sum, i) => sum + (i.approvedMinor ?? 0), 0)
  if (total === 0) refuse('budgets.claim.nothing-approved', 'Nothing on this claim would be approved.', { status: 422, remedy: 'Decline it with a note instead.' })
  const above = await secondAbove()
  if (above !== null && total > above) {
    unit.add({
      sql: "UPDATE budgets_claims SET first_approved_by = ?1, version = version + 1, updated_at = ?2 WHERE id = ?3 AND state = 'submitted' AND first_approved_by IS NULL AND version = ?4", // not-policy: numbered parameters
      params: [actor.accountId ?? null, at, claim.id, input.version],
    }).expect(1, changed())
    logEvent(unit, claim.id, { action: 'approved', by: actor.accountId ?? null, at, amountMinor })
    unit.audit({ action: 'update', record: ['budgets.claim', claim.id], detail: { approvedMinor: total, first: true } })
    await askSecond(unit, claim, actor, total)
    return { state: 'submitted' }
  }
  await settleApproval(unit, actor, claim, { decided: decided as Decided[], version: input.version, total, at })
  return { state: 'approved' }
}

/** C4's second approval: the treasurer, not the first approver, approves the amounts already decided. */
async function approveSecond(unit: UnitView, actor: Actor, claim: Claim, input: { items: Item[], version: number, any: boolean }): Promise<{ state: 'approved' }> {
  const { items } = input
  if (!(await maySecond(actor, claim, input.any))) refuse('budgets.claim.second', 'This claim needs a second approval from the treasurer, someone other than who approved it first.', { status: 403 })
  const total = items.reduce((sum, i) => sum + (i.approvedMinor ?? 0), 0)
  await settleApproval(unit, actor, claim, { decided: items as Decided[], version: input.version, total, at: nowMs() })
  return { state: 'approved' }
}

/** The approval that moves the claim: the expense posted, the request fulfilled, the claimant told (C5). */
type Decided = Item & { approvedMinor: number, lineId: string }
async function settleApproval(unit: UnitView, actor: Actor, claim: Claim, input: { decided: Decided[], version: number, total: number, at: number }): Promise<void> {
  const { decided, total, at } = input
  const postingId = await postExpense(unit, claim, decided, at)
  unit.add({
    sql: "UPDATE budgets_claims SET state = 'approved', approved_minor = ?1, decided_at = ?2, expense_posting_id = ?3, version = version + 1, updated_at = ?2 WHERE id = ?4 AND state = 'submitted' AND version = ?5", // not-policy: numbered parameters
    params: [total, at, postingId, claim.id, input.version],
  }).expect(1, changed())
  fulfil(unit, claim, total, at)
  claimAward(unit, claim, total, at)
  logEvent(unit, claim.id, { action: 'approved', by: actor.accountId ?? null, at, amountMinor: total, postingId })
  unit.audit({ action: 'state', record: ['budgets.claim', claim.id], detail: { from: 'submitted', to: 'approved', approvedMinor: total } })
  unit.announce('budgets.claim.decided', { claimId: claim.id, decision: 'approved', amountMinor: total }, { record: ['budgets.claim', claim.id] })
  await tellClaimant(unit, claim, { decision: 'approved', amountMinor: total, note: say(decided.some(i => i.partReason) ? 'budgets.told.note.approved-part' : 'budgets.told.note.approved') })
}

/** Tells the treasurers, other than the first approver and the claimant, that a claim waits on their second approval. */
async function askSecond(unit: UnitView, claim: Claim, first: Actor, total: number): Promise<void> {
  const treasurers = await holdersOf('budgets.claim.approve-any')
  const skip = new Set([first.accountId, claim.claimantId].filter(Boolean))
  const to = treasurers.filter(id => !skip.has(id))
  if (!to.length) return
  await notify(unit, 'budgets.claim-to-approve', {
    to,
    variables: { person: claim.claimantId ? await accountLabel(claim.claimantId) : '', amount: await formatMoney(total, claim.currency), number: claim.number ?? '', title: claim.title, link: `/console/budgets/claims/${claim.id}` },
    subject: ['budgets.claim', claim.id],
  })
}

/**
 * What a claim posts at approval: each item's net debits its category's account, tagged with its line and production,
 * its VAT debits Finance's VAT on purchases (BC-45), and claims-payable is credited with the whole.
 */
export async function postExpense(unit: UnitView, claim: Pick<Claim, 'id' | 'currency'>, items: (Pick<Item, 'categoryId' | 'amountMinor' | 'taxCode' | 'taxMinor'> & { approvedMinor: number, lineId: string })[], at: number): Promise<string> {
  const accounts = await all<{ lineId: string, accountId: string | null, productionId: string | null }>(
    `SELECT l.id AS lineId, k.account_id AS accountId, b.production_id AS productionId FROM budgets_lines l JOIN budgets_budgets b ON b.id = l.budget_id
      LEFT JOIN budgets_categories k ON k.id = l.category_id WHERE l.id IN (SELECT value FROM json_each(?))`, JSON.stringify([...new Set(items.map(i => i.lineId))]))
  const categoryAccounts = new Map((await all<{ id: string, accountId: string | null }>(
    'SELECT id, account_id AS accountId FROM budgets_categories WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(items.map(i => i.categoryId).filter(Boolean)))).map(r => [r.id, r.accountId]))
  const entries: EntryInput[] = []
  let total = 0
  for (const item of items) {
    if (!item.approvedMinor) continue
    const line = accounts.find(a => a.lineId === item.lineId)
    const account = item.categoryId ? (categoryAccounts.get(item.categoryId) ?? null) : (line?.accountId ?? null)
    const vat = approvedVat(item, item.approvedMinor)
    total += item.approvedMinor
    entries.push({ account: account ?? { key: 'budgets.expenses' }, amountMinor: item.approvedMinor - vat, budgetLineId: item.lineId, taxCode: item.taxCode, taxMinor: vat, ...(line?.productionId ? { productionId: line.productionId } : {}) })
    if (vat) entries.push({ account: { key: 'finance.vat-input' }, amountMinor: vat, forModule: 'finance' })
  }
  entries.push({ account: { key: 'budgets.claims-payable' }, amountMinor: -total })
  return postEntries(unit, {
    key: `budgets:claim:${claim.id}:expense`,
    source: { module: 'budgets', type: 'budgets.claim', id: claim.id },
    kind: 'transfer',
    purpose: 'expense',
    occurredAt: at,
    currency: claim.currency,
    entries,
  })
}

/** An approved claim against an award counts against it; never beyond what is left, even when two are approved at once (BC-39). */
function claimAward(unit: UnitView, claim: Claim, amountMinor: number, at: number): void {
  if (!claim.awardId) return
  unit.add({
    sql: "UPDATE budgets_awards SET claimed_minor = claimed_minor + ?1, updated_at = ?2 WHERE id = ?3 AND state = 'accepted' AND claimed_minor + ?1 <= amount_minor", // not-policy: numbered parameters
    params: [amountMinor, at, claim.awardId],
  }).expect(1, { code: 'budgets.award.over', reason: 'Approving this would claim more than is left of the award.' })
  unit.audit({ action: 'update', record: ['budgets.award', claim.awardId], detail: { claimedMinor: amountMinor, claimId: claim.id } })
}

/** A voided claim against an award gives back what it claimed, so it counts as committed again (BC-40). */
function releaseAward(unit: UnitView, claim: Claim, at: number): void {
  unit.add({ sql: 'UPDATE budgets_awards SET claimed_minor = max(0, claimed_minor - ?), updated_at = ? WHERE id = ?', params: [claim.approvedMinor ?? 0, at, claim.awardId] })
  unit.audit({ action: 'update', record: ['budgets.award', claim.awardId!], detail: { releasedMinor: claim.approvedMinor ?? 0, claimId: claim.id } })
}

/** BC-27: an approved claim fulfils the request it names, up to the request's amount, and keeps what it added. */
function fulfil(unit: UnitView, claim: Claim, amountMinor: number, at: number): void {
  if (!claim.requestId) return
  unit.add({
    sql: `UPDATE budgets_claims SET fulfilled_minor = coalesce((SELECT max(0, min(?1, r.amount_minor - r.fulfilled_minor)) FROM budgets_spending_requests r
            WHERE r.id = ?2 AND r.state = 'approved'), 0) WHERE id = ?3`, // not-policy: numbered parameters
    params: [amountMinor, claim.requestId, claim.id],
  })
  unit.add({
    sql: `UPDATE budgets_spending_requests SET fulfilled_minor = min(amount_minor, fulfilled_minor + ?1),
            state = CASE WHEN fulfilled_minor + ?1 >= amount_minor THEN 'fulfilled' ELSE state END, updated_at = ?2
          WHERE id = ?3 AND state = 'approved'`, // not-policy: numbered parameters
    params: [amountMinor, at, claim.requestId],
  })
}

export async function tellClaimant(unit: UnitView, claim: Claim, told: { decision: 'approved' | 'paid' | 'declined' | 'returned' | 'voided', amountMinor: number, note: string }): Promise<void> {
  const { decision, amountMinor, note } = told
  if (!claim.claimantId) return
  await notify(unit, 'budgets.claim-decided', {
    to: claim.claimantId,
    variables: { number: claim.number ?? '', title: claim.title, decision: say(`budgets.told.decision.${decision}`), amount: await formatMoney(amountMinor, claim.currency), note, link: claimLink(claim) },
    subject: ['budgets.claim', claim.id],
  })
}

/** Sends a claim back to its claimant to change (BC-23), or declines it; either way with a note they see. */
/** Sends a claim back to its claimant to change. */
export const sendBack = (unit: UnitView, actor: Actor, claim: Claim, input: { version: number, note: string }) => reject(unit, actor, claim, { ...input, decline: false })
/** Declines a claim; nothing is posted. */
export const decline = (unit: UnitView, actor: Actor, claim: Claim, input: { version: number, note: string }) => reject(unit, actor, claim, { ...input, decline: true })

async function reject(unit: UnitView, actor: Actor, claim: Claim, input: { version: number, note: string, decline: boolean }): Promise<void> {
  submitted(claim)
  await notOwn(actor, claim)
  await requireApprover(actor, claim, await itemsOf(claim.id))
  const state = input.decline ? 'declined' : 'returned'
  const at = nowMs()
  unit.add({ sql: "UPDATE budgets_claim_items SET approved_minor = NULL, part_reason = NULL WHERE claim_id IN (SELECT id FROM budgets_claims WHERE id = ? AND state = 'submitted' AND version = ?)", params: [claim.id, input.version] })
  unit.add({
    sql: `UPDATE budgets_claims SET state = ?1, first_approved_by = NULL, decided_at = CASE WHEN ?1 = 'declined' THEN ?2 ELSE decided_at END, version = version + 1, updated_at = ?2
          WHERE id = ?3 AND state = 'submitted' AND version = ?4`, // not-policy: numbered parameters
    params: [state, at, claim.id, input.version],
  }).expect(1, changed())
  logEvent(unit, claim.id, { action: state, by: actor.accountId ?? null, at, note: input.note })
  unit.audit({ action: 'state', record: ['budgets.claim', claim.id], detail: { from: 'submitted', to: state } })
  unit.announce('budgets.claim.decided', { claimId: claim.id, decision: state, amountMinor: 0 }, { record: ['budgets.claim', claim.id] })
  await tellClaimant(unit, claim, { decision: input.decline ? 'declined' : 'returned', amountMinor: claim.totalMinor, note: input.note })
}

/** Voids an approved claim nothing has been paid on (BC-25): the treasurer, never on their own; the expense is reversed. */
export async function voidClaim(unit: UnitView, actor: Actor, claim: Claim, input: { version: number, note: string }): Promise<void> {
  if (!(await can(actor, 'budgets.claim.approve-any')).allowed) refuse('budgets.claim.not-approver', 'Only the treasurer voids an approved claim.', { status: 403 })
  await notOwn(actor, claim)
  if (claim.state !== 'approved') refuse('budgets.claim.state', `This claim is ${claim.state}; only an approved claim can be voided.`, { status: 409 })
  if (claim.paidMinor > 0) refuse('budgets.claim.paid', 'Something has been paid on this claim, so it cannot be voided.', { status: 409 })
  const at = nowMs()
  const postingId = claim.expensePostingId ? await reversePosting(unit, claim.expensePostingId, { occurredAt: at }) : null
  unit.add({
    sql: "UPDATE budgets_claims SET state = 'voided', version = version + 1, updated_at = ? WHERE id = ? AND state = 'approved' AND paid_minor = 0 AND version = ?",
    params: [at, claim.id, input.version],
  }).expect(1, changed())
  if (claim.awardId) releaseAward(unit, claim, at)
  if (claim.requestId) {
    // Budgets 3: only what this claim fulfilled comes off, so other claims on the request still count.
    unit.add({
      sql: `UPDATE budgets_spending_requests SET fulfilled_minor = max(0, fulfilled_minor - ?1),
              state = CASE WHEN state = 'fulfilled' AND ?1 > 0 THEN 'approved' ELSE state END, updated_at = ?2 WHERE id = ?3`, // not-policy: numbered parameters
      params: [claim.fulfilledMinor, at, claim.requestId],
    })
  }
  logEvent(unit, claim.id, { action: 'voided', by: actor.accountId ?? null, at, note: input.note, postingId })
  unit.audit({ action: 'state', record: ['budgets.claim', claim.id], detail: { from: 'approved', to: 'voided' } })
  unit.announce('budgets.claim.decided', { claimId: claim.id, decision: 'voided', amountMinor: claim.approvedMinor ?? 0 }, { record: ['budgets.claim', claim.id] })
  await tellClaimant(unit, claim, { decision: 'voided', amountMinor: claim.approvedMinor ?? 0, note: input.note })
}

export interface WaitingClaim { id: string, number: string | null, title: string, claimantId: string | null, currency: string, totalMinor: number, submittedAt: number | null, overMinor: number, late: boolean, notAskedFirst: boolean }

/**
 * Which submitted claims, not this person's own, wait on them: an undecided item on a budget they
 * hold (an award's, for whoever manages awards), or a second approval they may give. Oldest first.
 */
export async function claimsFor(actor: Actor): Promise<Claim[]> {
  if (!actor.accountId) return []
  const rows = await all<Claim>(
    `SELECT ${COLUMNS} FROM budgets_claims c WHERE c.state = 'submitted' AND (c.claimant_id IS NULL OR c.claimant_id NOT IN (${accountScopeSql('?1')}))
      ORDER BY c.submitted_at`, actor.accountId)
  if (!rows.length) return []
  const open = await all<{ claimId: string, budgetId: string }>(`SELECT DISTINCT i.claim_id AS claimId, l.budget_id AS budgetId FROM budgets_claim_items i JOIN budgets_lines l ON l.id = i.line_id
    WHERE i.approved_minor IS NULL AND i.claim_id IN (SELECT id FROM budgets_claims WHERE state = 'submitted')`)
  const any = (await can(actor, 'budgets.claim.approve-any')).allowed
  const awards = (await can(actor, 'budgets.award.manage')).allowed
  const holds = new Map<string, boolean>()
  const held = async (budgetId: string) => {
    if (!holds.has(budgetId)) holds.set(budgetId, any || (await can(actor, 'budgets.budget.hold', ['budgets.budget', budgetId])).allowed)
    return holds.get(budgetId)!
  }
  const out: Claim[] = []
  for (const claim of rows) {
    const budgets = open.filter(o => o.claimId === claim.id).map(o => o.budgetId)
    let mine = false
    for (const b of budgets) mine ||= claim.awardId ? awards : await held(b)
    if (mine || await maySecond(actor, claim, any)) out.push(claim)
  }
  return out
}

/** Claims waiting on this person (BC-21), with what the Approvals page shows of each; oldest first. */
export async function claimsWaitingOn(actor: Actor): Promise<WaitingClaim[]> {
  const out: WaitingClaim[] = []
  for (const claim of await claimsFor(actor)) {
    const review = await reviewOf(actor, claim)
    out.push({
      id: claim.id, number: claim.number, title: claim.title, claimantId: claim.claimantId, currency: claim.currency, totalMinor: claim.totalMinor,
      submittedAt: claim.submittedAt, overMinor: review.overMinor, late: review.marks.lateItems.length > 0, notAskedFirst: review.marks.notAskedFirst,
    })
  }
  return out
}
