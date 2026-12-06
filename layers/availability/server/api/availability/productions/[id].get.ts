// AV-24: the Availability tab of a production's workspace, for the signed-in person only.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { productionTab } from '../../../production-tab'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => productionTab(actor.accountId!, getRouterParam(event, 'id', { decode: true })!))
