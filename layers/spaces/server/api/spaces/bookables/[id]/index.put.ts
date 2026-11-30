// The Details tab of a bookable.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { bookableRow, updateBookable } from '../../../../setup'
import { bookableDetails } from '../../../../inputs'

export default defineRoute({
  ability: 'spaces.bookable.manage',
  record: event => ['spaces.bookable', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: bookableDetails,
}, async (event, { input, unit }) => {
  updateBookable(unit.view(), await bookableRow(getRouterParam(event, 'id', { decode: true })!), input)
  return { bookableId: getRouterParam(event, 'id', { decode: true }) }
})
