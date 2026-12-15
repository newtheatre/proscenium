// governance.handing-over (part 3, H5): the outgoing holder of a post, from its pack opening until the
// grace period after their last day. By default it gives only the handover abilities.
import { defineFact } from '#kit'
import { handingOver, handingOverHolders } from '../handover/packs'
import { postOf } from '../office'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const post = await postOf(record)
  if (post === null) return false
  return handingOver(actor.accountId, post)
}, {
  holders: async (record) => {
    const post = await postOf(record)
    return post === null ? [] : handingOverHolders(post)
  },
})
