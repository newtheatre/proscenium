// A show report was submitted (PD-16): reports:all-submitted closes once every played performance has one.
import { defineListener } from '#kit'
import { ruleHoldsNow, settleRule } from '../rules'

export default defineListener(async (event, unit) => {
  const productionId = event.payload.productionId as string
  await settleRule(unit, productionId, 'reports:all-submitted', (await ruleHoldsNow(productionId, 'reports:all-submitted'))!)
})
