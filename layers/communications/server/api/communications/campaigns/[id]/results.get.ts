// COM-17: handed over, excluded by reason and core's delivery counts; final once copied.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { campaignById } from '../../../../campaigns'
import { campaignResults } from '../../../../engine'

export default defineRoute({ ability: 'communications.campaign.read', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'default' }, async (event) => {
  return await campaignResults(await campaignById(getRouterParam(event, 'id', { decode: true }) ?? ''))
})
