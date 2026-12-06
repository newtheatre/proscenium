// S2: one campaign, with the content checks it fails while it is a draft.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { campaignView } from '../../../campaigns'

export default defineRoute({ ability: 'communications.campaign.read', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'default' }, async (event, { actor }) => {
  return await campaignView(getRouterParam(event, 'id', { decode: true }) ?? '', actor)
})
