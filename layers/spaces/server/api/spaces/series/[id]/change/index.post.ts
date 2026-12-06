// Moves the dates of a series from one of them on, or all not yet started, to another time or room (SP-21, rule R6).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { seriesChangeInput } from '../../../../../inputs'
import { changeSeries } from '../../../../../series-change'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: seriesChangeInput,
}, async (event, { actor, input, unit }) => await changeSeries(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input))
