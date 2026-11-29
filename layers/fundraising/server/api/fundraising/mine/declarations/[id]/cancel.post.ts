// Cancel Gift Aid (A2, G8): the donor ends their own declaration, tomorrow or later.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { cancelMine } from '../../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: z.object({ endsOn: z.iso.date().optional() }).strict() }, async (event, { input, actor, unit }) =>
  cancelMine(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input.endsOn))
