// Budgets' answer to companies.settlement-note (BC-41): each award offered, accepted or closed for the
// engagement's company and production, with what has been claimed against it (BC-39), shown on its
// settlement for information and never posted.
import { all } from '#kit'
import { formatMoney } from '../../money'
import { say } from '../../say'

export default {
  async lines(engagement: { companyId: string, productionId: string | null }) {
    if (!engagement.productionId) return []
    const awards = await all<{ id: string, title: string, amountMinor: number, claimedMinor: number, currency: string, state: string }>(
      `SELECT a.id, a.title, a.amount_minor AS amountMinor, a.claimed_minor AS claimedMinor, b.currency, a.state
        FROM budgets_awards a JOIN budgets_lines l ON l.id = a.line_id JOIN budgets_budgets b ON b.id = l.budget_id
        WHERE a.company_id = ? AND a.production_id = ? AND a.state IN ('offered', 'accepted', 'closed') ORDER BY a.created_at, a.id`,
      engagement.companyId, engagement.productionId)
    const out = []
    for (const a of awards) {
      const words = { title: a.title, state: say(`budgets.told.award-states.${a.state}`), amount: await formatMoney(a.claimedMinor, a.currency) }
      out.push({ label: say(a.claimedMinor ? 'budgets.told.settlement-award-claimed' : 'budgets.told.settlement-award', words), amountMinor: a.amountMinor, currency: a.currency, link: `/console/budgets/awards/${a.id}` })
    }
    return out
  },
}
