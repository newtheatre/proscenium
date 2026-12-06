// EL-14 (N7): the nominee withdraws their own nomination until voting closes.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { withdrawNomination } from '../../../../nominate'
import { requireOwnNomination } from '../../../../nominations'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { actor, record, unit }) => {
  return withdrawNomination(unit.view(), await requireOwnNomination(actor, record!.id))
})
