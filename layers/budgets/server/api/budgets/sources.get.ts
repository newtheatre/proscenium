// The ledger's income accounts an income line can read (BC-07), by system key.
import { defineRoute } from '#kit'
import { incomeSources } from '#modules/finance'

export default defineRoute({ ability: 'budgets.budget.view', rateLimit: 'default' }, async () => ({
  sources: (await incomeSources()).filter(s => s.active).map(({ key, name, module }) => ({ key, name, module })),
}))
