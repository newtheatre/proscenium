// GV-03.2 (T6): the holder resigns, from today onwards. No ability: only the holder may.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireTerm, resign, resignInput } from '../../../../terms'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: resignInput,
}, async (event, { actor, input, unit }) => {
  await resign(unit.view(), actor, await requireTerm(getRouterParam(event, 'id', { decode: true })!), input)
  return { ok: true }
})
