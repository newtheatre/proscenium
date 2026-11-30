// S4: the active sponsors thanked on a production's public page (FR-33).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { publicSponsors } from '../../../../sponsors'

export default defineRoute({ public: true, rateLimit: 'default' }, async event => (
  { sponsors: await publicSponsors(getRouterParam(event, 'id', { decode: true }) ?? '') }
))
