// The grant applications made to a company as funder, for its Grants tab in Companies.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { grantsFrom } from '../../../../grants'

export default defineRoute({ ability: 'fundraising.grant.view', rateLimit: 'default' }, async event => ({ grants: await grantsFrom(getRouterParam(event, 'id', { decode: true }) ?? '') }))
