// The production was published, withdrawn or changed (PD-17): core:published and core:poster close and
// reopen by what holds now.
import { defineListener } from '#kit'
import { reopenByRule, ruleHoldsNow, settleRule } from '../rules'

export default defineListener(async (event, unit) => {
  const productionId = event.payload.productionId as string
  if (event.name === 'core.production.withdrawn') return reopenByRule(unit, productionId, 'core:published')
  if (event.name === 'core.production.published') return settleRule(unit, productionId, 'core:published', { holds: true, sourceId: productionId })
  const poster = await ruleHoldsNow(productionId, 'core:poster')
  if (poster) await settleRule(unit, productionId, 'core:poster', poster)
})
