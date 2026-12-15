// Funding awards (BC-38): every award, offered and accepted first, with what a new one may be made from.
import { all, defineRoute } from '#kit'
import { companyChoices, listAwards } from '../../../awards'

export default defineRoute({ ability: 'budgets.award.manage', rateLimit: 'default' }, async () => ({
  awards: await listAwards(),
  companies: await companyChoices(),
  productions: await all<{ id: string, title: string }>("SELECT id, title FROM core_productions WHERE state <> 'cancelled' ORDER BY created_at DESC LIMIT 200"), // not-policy: one picker's worth
  lines: await all<{ id: string, name: string, budgetName: string, currency: string }>(
    `SELECT l.id, l.name, b.name AS budgetName, b.currency FROM budgets_lines l JOIN budgets_budgets b ON b.id = l.budget_id
      WHERE b.state = 'approved' AND l.kind = 'expense' AND l.archived_at IS NULL ORDER BY b.name, l.sort_order`),
}))
