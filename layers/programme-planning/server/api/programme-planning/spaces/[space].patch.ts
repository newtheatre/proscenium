// PP-23: one space on the board or off it, its changeover and the tech features it offers.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { saveSpace, spaceInput } from '../../../spaces'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  rateLimit: 'write',
  idempotent: true,
  input: spaceInput,
}, async (event, { input, unit }) => {
  saveSpace(unit, getRouterParam(event, 'space', { decode: true })!, input)
  return { ok: true }
})
