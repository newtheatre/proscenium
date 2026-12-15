// Correcting an approved or paid settlement (rule S10, CO-36): a new version, drafted with a reason,
// replaces it at once; approving that version reverses the posting of the last one approved and posts
// its own. Payments recorded against any version count towards the one that stands.
import { all, first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { reversePosting } from '#modules/finance'

/** The nearest version this one replaces, through drafts, that was approved: its posting and what it kept from the deposit. */
export async function correctedBy(settlementId: string): Promise<{ id: string, version: number, postingId: string | null, keptMinor: number } | null> {
  const row = await first<{ id: string, version: number, postingId: string | null, keptMinor: number | null }>(`WITH RECURSIVE chain(id, depth) AS (
      SELECT supersedes_id, 1 FROM companies_settlements WHERE id = ?
      UNION ALL SELECT s.supersedes_id, c.depth + 1 FROM companies_settlements s JOIN chain c ON s.id = c.id WHERE s.approved_by IS NULL
    )
    SELECT s.id, s.version, s.posting_id AS postingId, (SELECT sum(-amount_minor) FROM companies_settlement_lines l WHERE l.settlement_id = s.id AND l.kind = 'deposit-kept') AS keptMinor
    FROM chain c JOIN companies_settlements s ON s.id = c.id WHERE s.approved_by IS NOT NULL ORDER BY c.depth LIMIT 1`, settlementId)
  return row ? { ...row, keptMinor: row.keptMinor ?? 0 } : null
}

/** Paid to the company less received from it, against every version of the engagement's settlement (S9, S10). */
export async function paidSigned(engagementId: string): Promise<number> {
  return (await first<{ n: number | null }>(`SELECT sum(CASE direction WHEN 'out' THEN amount_minor ELSE -amount_minor END) AS n FROM companies_settlement_payments
    WHERE settlement_id IN (SELECT id FROM companies_settlements WHERE engagement_id = ?)`, engagementId))!.n ?? 0
}

/** S10: drafting a correction replaces the approved version in the batch; a settled engagement is completed again until it is paid. */
export function beginCorrection(unit: UnitView, actor: Actor, final: { id: string, engagementId: string, state: string, withdrawing: boolean }): void {
  const at = nowMs()
  // With Invoices on, only while its document is not issued; Invoicing then deletes its draft.
  unit.add({ sql: `UPDATE companies_settlements SET state = 'superseded', updated_at = ? WHERE id = ? AND state = ?${final.withdrawing ? ' AND invoice_ref IS NULL' : ''}`, params: [at, final.id, final.state] })
    .expect(1, { code: 'companies.settlement.changed-elsewhere', reason: 'Someone changed this settlement just now.', remedy: 'Reload the page.' })
  if (final.withdrawing) unit.announce('companies.settlement.withdrawn', { settlementId: final.id }, { record: ['companies.settlement', final.id] })
  unit.add({
    sql: `INSERT INTO companies_engagement_events (id, engagement_id, kind, from_state, to_state, detail, actor_id, at, created_at)
          SELECT ?, id, 'moved', state, 'completed', ?, ?, ?, ? FROM companies_engagements WHERE id = ? AND state = 'settled'`,
    params: [newId('cpev'), JSON.stringify({ settlementId: final.id, correcting: true }), actor.accountId ?? null, at, at, final.engagementId],
  })
  unit.add({ sql: 'UPDATE companies_engagements SET state = \'completed\', updated_at = ? WHERE id = ? AND state = \'settled\'', params: [at, final.engagementId] })
  unit.audit({ action: 'state', record: ['companies.settlement', final.id], detail: { from: final.state, to: 'superseded', correcting: true } })
}

/** S10 at approval: the posting of the version corrected is reversed in the same batch as the new one posts. */
export async function reverseCorrected(unit: UnitView, settlementId: string): Promise<void> {
  const before = await correctedBy(settlementId)
  if (before?.postingId) await reversePosting(unit, before.postingId, { occurredAt: nowMs() })
}

/** The reason a correction was drafted, for refusing one without it. */
export function needReason(reason: string | undefined, version: number, state: string): string {
  if (!reason) refuse('companies.settlement.final', `Version ${version} is ${state}, so a new version corrects it.`, { status: 409, remedy: 'Say why it is being corrected.', fields: { correctionReason: 'companies.settlement.reason-needed' } })
  return reason!
}

/** Each version's place in a chain of corrections, for the screens: the version it corrects, if it is a correction. */
export async function correctionsOf(engagementId: string): Promise<Map<string, number>> {
  const rows = await all<{ id: string, supersedesId: string | null, version: number, approvedBy: string | null }>(
    'SELECT id, supersedes_id AS supersedesId, version, approved_by AS approvedBy FROM companies_settlements WHERE engagement_id = ?', engagementId)
  const byId = new Map(rows.map(r => [r.id, r]))
  const out = new Map<string, number>()
  for (const r of rows) {
    let up = r.supersedesId ? byId.get(r.supersedesId) : undefined
    while (up && !up.approvedBy) up = up.supersedesId ? byId.get(up.supersedesId) : undefined
    if (up) out.set(r.id, up.version)
  }
  return out
}
