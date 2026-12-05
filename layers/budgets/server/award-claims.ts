// Claims against funding awards (BC-39, BC-40, spec part 3). A lump sum accepted is claimed at once: one
// item for the whole amount, made by the system for the company, approved by the act of recording the
// acceptance and paid to the company's payee. An award paid against receipts is claimed by the
// company's contacts, item by item. Fully claimed and paid, the award closes.
import { all, first, newId, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import type { Award } from './awards'
import { postExpense } from './claim-decisions'
import { logEvent, takeNumber, type Claim } from './claims'
import { say } from './say'

/** BC-40: the lump sum's claim, approved and owed, in the unit that records the acceptance. */
export async function lumpSumClaim(unit: UnitView, actor: Actor, award: Award): Promise<string> {
  const id = newId('ecl')
  const at = nowMs()
  const category = await first<{ categoryId: string | null }>('SELECT category_id AS categoryId FROM budgets_lines WHERE id = ?', award.lineId)
  const item = { categoryId: category?.categoryId ?? null, amountMinor: award.amountMinor, taxCode: 'none', taxMinor: 0, approvedMinor: award.amountMinor, lineId: award.lineId }
  const postingId = await postExpense(unit, { id, currency: award.currency }, [item], at)
  const number = await takeNumber(unit)
  unit.add({
    sql: `INSERT INTO budgets_claims (id, number, claimant_id, award_id, title, state, currency, total_minor, approved_minor, pay_route, decided_at, expense_posting_id, created_at, updated_at)
      VALUES (?, ?, NULL, ?, ?, 'approved', ?, ?, ?, 'bank-transfer', ?, ?, ?, ?)`,
    params: [id, number, award.id, award.title, award.currency, award.amountMinor, award.amountMinor, at, postingId, at, at],
  })
  unit.add({
    sql: `INSERT INTO budgets_claim_items (id, claim_id, spent_on, description, amount_minor, line_id, category_id, no_receipt_reason, approved_minor, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    params: [newId('eci'), id, await today(), award.title, award.amountMinor, award.lineId, item.categoryId, say('budgets.told.lump-sum.no-receipt'), award.amountMinor, at, at],
  })
  unit.add({ sql: 'UPDATE budgets_awards SET claimed_minor = amount_minor, updated_at = ? WHERE id = ? AND claimed_minor = 0', params: [at, award.id] }).expect(1, { code: 'budgets.award.changed', reason: 'This award changed while you were looking at it.' })
  logEvent(unit, id, { action: 'approved', by: actor.accountId ?? null, at, amountMinor: award.amountMinor, postingId, note: say('budgets.told.lump-sum.made') })
  unit.audit({ action: 'create', record: ['budgets.claim', id], detail: { awardId: award.id, amountMinor: award.amountMinor, state: 'approved' } })
  unit.announce('budgets.claim.decided', { claimId: id, decision: 'approved', amountMinor: award.amountMinor }, { record: ['budgets.claim', id] })
  return id
}

/** BC-39: a contact starts a draft claim against an accepted award paid against receipts, by its day to claim by. */
export async function startAwardClaim(unit: UnitView, actor: Actor, award: Award, title: string): Promise<string> {
  if (award.state !== 'accepted' || award.paidAs !== 'receipts') refuse('budgets.award.wrong-state', 'Claims are made against an accepted award paid against receipts.', { status: 409, detail: { state: award.state } })
  if (award.claimBy && award.claimBy < await today()) refuse('budgets.award.too-late', 'The day to claim this award by has passed.', { status: 409, remedy: 'Ask the theatre whether you may still claim.' })
  if (award.claimedMinor >= award.amountMinor) refuse('budgets.award.over', 'All of this award has been claimed.', { status: 409 })
  const id = newId('ecl')
  unit.add({
    sql: "INSERT INTO budgets_claims (id, claimant_id, award_id, title, state, currency, pay_route, created_at, updated_at) VALUES (?, ?, ?, ?, 'draft', ?, 'bank-transfer', ?, ?)",
    params: [id, actor.accountId ?? null, award.id, title, award.currency, nowMs(), nowMs()],
  })
  unit.audit({ action: 'create', record: ['budgets.claim', id], detail: { awardId: award.id } })
  return id
}

/** A claim against an award paid in full: the award closes once all it promised is claimed and nothing is left to pay. */
export async function closeIfSettled(unit: UnitView, claim: Claim): Promise<void> {
  if (!claim.awardId) return
  const award = await first<{ state: string, left: number }>('SELECT state, amount_minor - claimed_minor AS left FROM budgets_awards WHERE id = ?', claim.awardId)
  if (award?.state !== 'accepted' || award.left > 0) return
  const open = await all("SELECT 1 FROM budgets_claims WHERE award_id = ? AND id <> ? AND state IN ('draft', 'submitted', 'returned', 'approved')", claim.awardId, claim.id)
  if (open.length) return
  const at = nowMs()
  unit.add({ sql: "UPDATE budgets_awards SET state = 'closed', closed_at = ?, updated_at = ? WHERE id = ? AND state = 'accepted'", params: [at, at, claim.awardId] })
  unit.audit({ action: 'state', record: ['budgets.award', claim.awardId], detail: { from: 'accepted', to: 'closed', claimId: claim.id } })
}

/** Whom a claim against an award pays: the company, whose bank details Payments holds. */
export async function awardPayee(awardId: string): Promise<{ module: string, id: string } | null> {
  const award = await first<{ companyId: string }>('SELECT company_id AS companyId FROM budgets_awards WHERE id = ?', awardId)
  return award ? { module: 'companies', id: award.companyId } : null
}

export interface AwardClaim { id: string, number: string | null, title: string, state: string, totalMinor: number, approvedMinor: number | null, paidMinor: number, claimantId: string | null }

/** The claims against an award, oldest first, for its page. */
export const claimsOf = (awardId: string): Promise<AwardClaim[]> => all<AwardClaim>(
  `SELECT id, number, title, state, total_minor AS totalMinor, approved_minor AS approvedMinor, paid_minor AS paidMinor, claimant_id AS claimantId
    FROM budgets_claims WHERE award_id = ? ORDER BY created_at, id`, awardId)
