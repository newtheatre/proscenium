// EL-15: the nominee removes their nomination's photo while nominations are open.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireOwnNomination } from '../../../../nominations'
import { removePhoto } from '../../../../photos'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { actor, record, unit }) => {
  await removePhoto(unit.view(), await requireOwnNomination(actor, record!.id))
  return { ok: true }
})
