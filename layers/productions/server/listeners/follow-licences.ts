// A licence changed state (PD-16): licence:secured and licence:return-sent close and reopen by what holds
// now, read after the change committed.
import { defineListener } from '#kit'
import { ruleHoldsNow, settleRule } from '../rules'

export default defineListener(async (event, unit) => {
  const productionId = event.payload.productionId as string
  for (const ref of ['licence:secured', 'licence:return-sent']) await settleRule(unit, productionId, ref, (await ruleHoldsNow(productionId, ref))!)
})
