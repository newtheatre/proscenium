// FR-13: the campaigns open now that are tied to a production, for its public page.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { openCampaigns } from '../../../../support'

export default defineRoute({ public: true, rateLimit: 'default' }, async event => (
  { campaigns: await openCampaigns(getRouterParam(event, 'id', { decode: true }) ?? '') }
))
