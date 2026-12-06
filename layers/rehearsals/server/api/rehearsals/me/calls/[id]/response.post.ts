// A1, RH-32: seen, or cannot come with a note, on a call the person is called to.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { responseInput } from '../../../../../../shared/mine'
import { respond } from '../../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: responseInput },
  async (event, { input, unit, actor }) => respond(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input))
