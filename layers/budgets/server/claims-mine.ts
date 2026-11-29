// A person's own expense claims for the members' area (BC-19). Claims against a funding award are the
// company's and live with the award on My account (BC-39), so they are left out.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { ClaimState } from './claims'

export interface ClaimSummary { id: string, number: string | null, title: string, state: ClaimState, currency: string, totalMinor: number, approvedMinor: number | null, submittedAt: number | null, createdAt: number }
const SUMMARY = 'c.id, c.number, c.title, c.state, c.currency, c.total_minor AS totalMinor, c.approved_minor AS approvedMinor, c.submitted_at AS submittedAt, c.created_at AS createdAt'

/** The person's own claims, open ones first, newest first. */
export async function myClaims(accountId: string): Promise<ClaimSummary[]> {
  return all<ClaimSummary>(
    `SELECT ${SUMMARY} FROM budgets_claims c WHERE c.award_id IS NULL AND c.claimant_id IN (${accountScopeSql('?1')})
      ORDER BY c.state NOT IN ('draft', 'returned', 'submitted', 'approved'), c.created_at DESC`, accountId)
}
