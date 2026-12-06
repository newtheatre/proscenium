// COM-21: a production's Messages tab, its notices and its performances', and whom a new one may go to from here.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { recordMessages } from '../../../../about'

export default defineRoute({ ability: 'communications.campaign.read', rateLimit: 'default' }, async (event, { actor }) =>
  recordMessages(actor, { production: getRouterParam(event, 'id', { decode: true }) ?? '' }))
