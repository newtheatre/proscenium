// RH-06, C1: point a call kind at another Spaces purpose.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { setKindPurpose } from '../../../kinds'

export default defineRoute({
  ability: 'rehearsals.settings.manage',
  rateLimit: 'write',
  input: z.object({ purposeSlug: z.string().min(1).max(60) }).strict(), // not-policy: a slug's length
}, async (event, { input, unit }) => {
  await setKindPurpose(unit.view(), getRouterParam(event, 'id', { decode: true })!, input.purposeSlug)
  return { ok: true }
})
