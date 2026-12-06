// T3: the campaigns tied to a production, for its Fundraising tab.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { campaignsFor } from '../../../../campaigns'

export default defineRoute({ ability: 'fundraising.campaign.manage', record: e => ['core.production', getRouterParam(e, 'id', { decode: true })], rateLimit: 'default' }, async event => ({ campaigns: await campaignsFor(getRouterParam(event, 'id', { decode: true })!) }))
