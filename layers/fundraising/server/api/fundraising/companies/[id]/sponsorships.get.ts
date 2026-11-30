// T2: a company's sponsorships, on its page in Companies (FR-33).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { listSponsorships } from '../../../../sponsorships'

export default defineRoute({ ability: 'fundraising.sponsorship.view', rateLimit: 'default' }, async event => (
  { sponsorships: await listSponsorships(getRouterParam(event, 'id', { decode: true }) ?? '') }
))
