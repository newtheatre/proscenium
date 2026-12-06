// RH-05: a production's rehearsal period and defaults, made the first time.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { scheduleInput } from '../../../../../shared/calls'
import { saveSchedule } from '../../../../schedules'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: scheduleInput,
}, async (event, { input, unit }) => ({ scheduleId: await saveSchedule(unit.view(), getRouterParam(event, 'id', { decode: true })!, input) }))
