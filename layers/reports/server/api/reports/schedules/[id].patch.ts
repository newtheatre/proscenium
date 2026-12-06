// Changes a schedule, or pauses, resumes, takes over or ends it (S6). Its owner holds manage on it.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { actOnSchedule, changeSchedule } from '../../../schedules'
import { scheduleFields } from '../../../schedule-input'

export default defineRoute({
  ability: 'reports.schedule.manage',
  record: event => ['reports.schedule', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.union([z.object({ action: z.enum(['pause', 'resume', 'take-over', 'end']) }), scheduleFields]),
}, async (event, { actor, input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true })!
  if ('action' in input) await actOnSchedule(unit.view(), actor, id, input.action)
  else await changeSchedule(unit.view(), actor, id, input)
  return { ok: true }
})
