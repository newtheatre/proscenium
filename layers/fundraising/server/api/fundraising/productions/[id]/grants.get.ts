// FR-52: the grant applications for a production, for its Grants tab, with what was awarded and received.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { grantsFor } from '../../../../grants'

export default defineRoute({ ability: 'fundraising.grant.view', rateLimit: 'default' }, async event => ({ grants: await grantsFor(getRouterParam(event, 'id', { decode: true })!) }))
