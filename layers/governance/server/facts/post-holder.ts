// governance.post-holder (part 3): a term in office of the post in hand, or of any post when none is.
// Pinned to one post, it gives that post's holder what the theatre maps to it, such as the Treasurer.
import { defineFact } from '#kit'
import { holdsOffice, officeHolders, postOf } from '../office'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const post = await postOf(record)
  if (post === null) return false
  return holdsOffice(actor.accountId, post ? { post } : {})
}, {
  holders: async (record) => {
    const post = await postOf(record)
    return post === null ? [] : officeHolders(post ? { post } : {})
  },
})
