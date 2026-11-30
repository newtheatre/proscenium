// The person picker on the Works tab: whoever manages the works may find the artist to link, without
// the site-wide people search. The same answer as core's picker, never contact details.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { searchAccounts } from '#modules/core'
import { peopleInput } from '../../../../inputs'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['core.production', getRouterParam(event, 'id', { decode: true })], rateLimit: 'default', input: peopleInput }, async (_event, { input }) => ({ people: await searchAccounts(input.q) }))
