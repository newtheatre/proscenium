// governance.member-of (part 3): a term in office on any post of the body in hand, or of any body when
// none is. Pinned on the permission screen to one body, such as the Committee.
import { defineFact } from '#kit'
import { bodyOf, holdsOffice, officeHolders } from '../office'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const body = await bodyOf(record)
  if (body === null) return false
  return holdsOffice(actor.accountId, body ? { body } : {})
}, {
  holders: async (record) => {
    const body = await bodyOf(record)
    return body === null ? [] : officeHolders(body ? { body } : {})
  },
})
