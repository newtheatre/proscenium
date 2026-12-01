// What claims hold on a budget's lines, read by the budget's figures and its close guard. Kept apart
// from claims.ts, which reads budgets.ts, so the figures can count claims without an import cycle.
import { all, first } from '#kit'

/** Claims that keep a budget open: submitted or sent back, with an item on one of its lines. */
export async function openClaimsOn(budgetId: string): Promise<number> {
  const row = await first<{ n: number }>(
    `SELECT count(DISTINCT c.id) AS n FROM budgets_claims c JOIN budgets_claim_items i ON i.claim_id = c.id
      WHERE c.state IN ('submitted', 'returned') AND i.line_id IN (SELECT id FROM budgets_lines WHERE budget_id = ?)`, budgetId)
  return row?.n ?? 0
}

/** What an approved request still holds on its line, which a claim naming it spends first (part 3); SQL on claims `c` and items `i`. */
export const REQUEST_COVER = `coalesce((SELECT r.amount_minor - r.fulfilled_minor FROM budgets_spending_requests r
  WHERE r.id = c.request_id AND r.state = 'approved' AND r.line_id = i.line_id), 0)`

/**
 * What submitted claims ask of each line of a budget, less any VAT the theatre reclaims, for its
 * Pending figure (BC-10, BC-45). What a claim's approved request holds is committed already, so not pending too.
 */
export async function pendingOn(budgetId: string, exceptClaimId?: string): Promise<Map<string, number>> {
  const rows = await all<{ lineId: string, amountMinor: number }>(
    `SELECT lineId, sum(max(0, asked - covered)) AS amountMinor FROM (
      SELECT i.line_id AS lineId, sum(coalesce(i.approved_minor, i.amount_minor) - i.tax_minor * coalesce(i.approved_minor, i.amount_minor) / i.amount_minor) AS asked, ${REQUEST_COVER} AS covered
      FROM budgets_claim_items i JOIN budgets_claims c ON c.id = i.claim_id
      WHERE c.state = 'submitted' AND c.id <> ?2 AND i.line_id IN (SELECT id FROM budgets_lines WHERE budget_id = ?1) GROUP BY c.id, i.line_id
    ) GROUP BY lineId`, budgetId, exceptClaimId ?? '') // not-policy: numbered parameters
  return new Map(rows.map(r => [r.lineId, r.amountMinor]))
}

/** What the claim's approved request still holds on each line: the money approving it spends without going further over. */
export async function coverOf(claimId: string): Promise<Map<string, number>> {
  const rows = await all<{ lineId: string, covered: number }>(
    `SELECT DISTINCT i.line_id AS lineId, ${REQUEST_COVER} AS covered FROM budgets_claim_items i JOIN budgets_claims c ON c.id = i.claim_id WHERE c.id = ?`, claimId)
  return new Map(rows.filter(r => r.covered > 0).map(r => [r.lineId, r.covered]))
}
