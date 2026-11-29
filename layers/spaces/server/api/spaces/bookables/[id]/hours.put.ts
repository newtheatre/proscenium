// A bookable's week of opening hours, or always open (SP-06).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { bookableRow, setHours } from '../../../../setup'
import { hoursInput } from '../../../../inputs'

export default defineRoute({
  ability: 'spaces.bookable.manage',
  record: event => ['spaces.bookable', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: hoursInput,
}, async (event, { input, unit }) => {
  setHours(unit.view(), await bookableRow(getRouterParam(event, 'id', { decode: true })!), input)
  return { bookableId: getRouterParam(event, 'id', { decode: true }) }
})
