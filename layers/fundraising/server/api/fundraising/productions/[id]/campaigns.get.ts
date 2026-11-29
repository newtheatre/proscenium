// T3: the campaigns tied to a production, for its Fundraising tab.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { campaignsFor } from '../../../../campaigns'

export default defineRoute({ ability: 'fundraising.campaign.manage', rateLimit: 'default' }, async event => ({ campaigns: await campaignsFor(getRouterParam(event, 'id')!) }))
