// Budgets' answer to companies.settlement-note (BC-41): each award offered, accepted or closed for the
// engagement's company and production, shown on its settlement for information and never posted.
import { all } from '#kit'

export default {
  async lines(engagement: { companyId: string, productionId: string | null }) {
    if (!engagement.productionId) return []
    const awards = await all<{ id: string, title: string, amountMinor: number, currency: string, state: string }>(
      `SELECT a.id, a.title, a.amount_minor AS amountMinor, b.currency, a.state
        FROM budgets_awards a JOIN budgets_lines l ON l.id = a.line_id JOIN budgets_budgets b ON b.id = l.budget_id
        WHERE a.company_id = ? AND a.production_id = ? AND a.state IN ('offered', 'accepted', 'closed') ORDER BY a.created_at, a.id`,
      engagement.companyId, engagement.productionId)
    return awards.map(a => ({ label: `${a.title}, ${a.state}`, amountMinor: a.amountMinor, currency: a.currency, link: `/console/budgets/awards/${a.id}` }))
  },
}
