// front-of-house.leading-shift (part 3): on shift in a lead duty. The person running the night.
import { defineFact } from '#kit'
import { onShift, onShiftHolders, onShiftPerformances, workScope } from '../authority'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const scope = await workScope(record)
  if (scope === null) return false
  const { holds, until } = await onShift(actor.accountId, scope, { lead: true })
  return { holds, until }
}, {
  holders: async (record) => {
    const scope = await workScope(record)
    return scope === null ? [] : onShiftHolders(scope, { lead: true })
  },
  records: async actor => actor.accountId ? onShiftPerformances(actor.accountId, { lead: true }) : [],
})
