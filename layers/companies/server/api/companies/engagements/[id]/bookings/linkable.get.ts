// CO-14: room bookings this person could link to the hire, matching what they typed.
import { getQuery, getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { hireSearchInput, hireSource } from '../../../../../hires'

export default defineRoute({
  ability: 'companies.engagement.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const source = await hireSource()
  const q = hireSearchInput.safeParse(getQuery(event)).data?.q ?? ''
  return { bookings: source ? await source.linkable(q, actor) : [] }
})
