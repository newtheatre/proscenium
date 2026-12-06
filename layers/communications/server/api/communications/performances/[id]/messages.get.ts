// COM-21: a performance's Messages tab, the notices about it and whom a new one may go to from here.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { recordMessages } from '../../../../about'

export default defineRoute({ ability: 'communications.campaign.read', rateLimit: 'default' }, async (event, { actor }) =>
  recordMessages(actor, { performance: getRouterParam(event, 'id', { decode: true }) ?? '' }))
