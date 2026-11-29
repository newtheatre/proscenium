// PL-2: keeps the plan made on this device before signing in, merged into mine.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalParam, keepDeviceInput } from '../../../../inputs'
import { keepDevice } from '../../../../plan'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: keepDeviceInput }, async (event, { actor, unit, input }) => {
  await keepDevice(unit, actor, festivalParam(getRouterParam(event, 'id', { decode: true })), input.performanceIds)
  return { kept: true }
})
