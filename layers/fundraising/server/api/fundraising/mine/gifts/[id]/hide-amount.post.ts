// K3: the donor withdraws their consent to their amount showing beside their name.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { hideMyAmount } from '../../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) =>
  hideMyAmount(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!))
