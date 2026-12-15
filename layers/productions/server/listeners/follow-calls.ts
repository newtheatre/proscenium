// A rehearsal call was published or cancelled (PD-18): call:<kind> closes, and reopens only what it
// closed once no call of that kind stands for the production.
import { defineListener } from '#kit'
import { closeByRule, reopenByRule } from '../rules'

export default defineListener(async (event, unit) => {
  const { callId, productionId, kindSlug, kindRemains } = event.payload as { callId: string, productionId: string, kindSlug: string, kindRemains?: boolean }
  const ref = `call:${kindSlug}`
  if (event.name === 'rehearsals.call.published') closeByRule(unit, productionId, ref, callId)
  else if (!kindRemains) reopenByRule(unit, productionId, ref)
  else return
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { kind: kindSlug, callId } })
})
