// An opening's page (S6, BAR-41): its takings by category and by method, top sellers, stock used and refusals.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { openingSummary } from '../../../../opening-summary'

export default defineRoute({ ability: 'bar.sale.view', rateLimit: 'default' }, async event => await openingSummary(getRouterParam(event, 'id', { decode: true }) ?? ''))
