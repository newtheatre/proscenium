// What a claim against a funding award may hold (BC-39): its items charge the award's line, and it asks
// for no more than is left of the award. Kept apart from award-claims.ts, which reads claims.ts.
import { first, refuse } from '#kit'
import type { Claim, ItemInput } from './claims'
import { formatMoney } from './money'

/** An item of a claim against an award charges the award's line, whatever was sent (BC-39). */
export async function lockedTo(claim: Claim, sent: ItemInput): Promise<ItemInput> {
  if (!claim.awardId) return sent
  return { ...sent, lineId: (await first<{ lineId: string }>('SELECT line_id AS lineId FROM budgets_awards WHERE id = ?', claim.awardId))?.lineId ?? null }
}

/** A claim against an award asks for no more than is left of it, while it stands accepted (BC-39). */
export async function withinAward(claim: Claim): Promise<void> {
  if (!claim.awardId) return
  const left = (await first<{ n: number }>("SELECT amount_minor - claimed_minor AS n FROM budgets_awards WHERE id = ? AND state = 'accepted'", claim.awardId))?.n ?? 0
  if (claim.totalMinor > left) refuse('budgets.award.over', `This claim asks for ${await formatMoney(claim.totalMinor, claim.currency)} and ${await formatMoney(left, claim.currency)} is left of the award.`, { status: 422, detail: { totalMinor: String(claim.totalMinor), leftMinor: String(left) }, remedy: 'Take items off until it fits what is left.' })
}
