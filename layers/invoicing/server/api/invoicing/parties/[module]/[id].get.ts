// A party's standing terms for its record tab (IE-29): a company, or a person's account.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { partyModuleOf, partyScreen } from '../../../../parties'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (event, { actor }) => {
  return await partyScreen(actor, partyModuleOf(getRouterParam(event, 'module', { decode: true })), getRouterParam(event, 'id', { decode: true }) ?? '')
})
