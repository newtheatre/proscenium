// Pauses, resumes or deletes a scheduled export (IE-30).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { actOnSchedule } from '../../../../schedules'

export default defineRoute({
  ability: 'invoicing.export.manage',
  rateLimit: 'write',
  input: z.object({ action: z.enum(['pause', 'resume', 'delete']) }).strict(),
}, async (event, { input, unit }) => {
  await actOnSchedule(unit, getRouterParam(event, 'id', { decode: true })!, input.action)
  return { ok: true }
})
