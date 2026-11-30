// GV-23.4, M4: an expected person sends apologies, or takes them back, until the meeting starts.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { apologiesInput, sendApologies } from '../../../../meetings/attendance'
import { requireVisible } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: apologiesInput,
}, async (event, { actor, input, unit }) => {
  const { meeting } = await requireVisible(actor, getRouterParam(event, 'id', { decode: true }) ?? '')
  sendApologies(unit.view(), actor, meeting, input.apologies)
  return { ok: true }
})
