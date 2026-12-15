// Funds (FR-05): every fund, the archived after the rest, each with its grants' conditions (GR4).
import { defineRoute } from '#kit'
import { conditionsByFund, listFunds } from '../../../funds'

export default defineRoute({ ability: 'fundraising.fund.manage', rateLimit: 'default' }, async () => {
  const conditions = await conditionsByFund()
  return { funds: (await listFunds()).map(f => ({ ...f, conditions: conditions.get(f.id) ?? [] })) }
})
