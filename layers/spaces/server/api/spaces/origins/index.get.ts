// What the "make bookable" offer shows for another module's record (SP-49): its description from
// that module, and the bookable already made from it, if any.
import { getQuery } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { bookableOfOrigin, describeOrigin } from '../../../origins'

// A record type is a dotted module key and an id a kit id; anything else names nothing.
const TYPE = /^[a-z][a-z\d.-]*$/
const ID = /^[\w-]+$/

export default defineRoute({ ability: 'spaces.bookable.manage', rateLimit: 'default' }, async (event) => {
  const { type, id } = getQuery(event)
  if (typeof type !== 'string' || typeof id !== 'string' || !TYPE.test(type) || !ID.test(id))
    refuse('spaces.origin.not-found', 'There is no such thing to make bookable.', { status: 404 })
  const origin = await describeOrigin(type as string, id as string)
  return { origin, bookable: await bookableOfOrigin(type as string, id as string) }
})
