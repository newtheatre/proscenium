// Sets a party's standing terms (IE-29), read wherever an invoice to them is drafted or falls due.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { partyFields, partyModuleOf, saveParty } from '../../../../parties'

export default defineRoute({ ability: 'invoicing.invoice.draft', rateLimit: 'write', input: partyFields }, async (event, { input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  await saveParty(unit, partyModuleOf(getRouterParam(event, 'module', { decode: true })), id, input)
  return { partyId: id }
})
