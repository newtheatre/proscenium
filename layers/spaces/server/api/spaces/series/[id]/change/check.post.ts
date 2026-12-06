// Every date of a series in scope at a new time or room, each with what would happen to it (SP-21, rule R6).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { seriesChangeInput } from '../../../../../inputs'
import { checkSeriesChange } from '../../../../../series-change'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: seriesChangeInput }, async (event, { actor, input }) => await checkSeriesChange(actor, getRouterParam(event, 'id', { decode: true })!, input))
