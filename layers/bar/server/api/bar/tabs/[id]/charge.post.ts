// Adds the till's basket to a tab instead of taking payment (BAR-24): the bar panel's own input.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { panelInput } from '../../../../selling'
import { chargeToTab } from '../../../../tabs'

export default defineRoute({ ability: 'bar.tab.open', rateLimit: 'write', input: panelInput }, async (event, { unit, input }) => await chargeToTab(unit, getRouterParam(event, 'id', { decode: true })!, input))
