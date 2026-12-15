// front-of-house.on-shift (part 3): authority to work one performance while the shift's window is
// open. A standing, so asked with no record it answers for any performance now.
import { defineFact } from '#kit'
import { onShift, onShiftHolders, onShiftPerformances, workScope } from '../authority'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const scope = await workScope(record)
  if (scope === null) return false
  const { holds, until } = await onShift(actor.accountId, scope)
  return { holds, until }
}, {
  holders: async (record) => {
    const scope = await workScope(record)
    return scope === null ? [] : onShiftHolders(scope)
  },
  records: async actor => actor.accountId ? onShiftPerformances(actor.accountId) : [],
})
