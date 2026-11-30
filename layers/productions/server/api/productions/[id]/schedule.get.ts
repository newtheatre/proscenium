// S17 and PD-06: the production's schedule, every source the viewer may see, merged by date.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { getProduction } from '#modules/core'
import { scheduleInput, scheduleOf } from '../../../workspace'

export default defineRoute({
  ability: 'productions.task.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: scheduleInput,
}, async (_event, { actor, input, record }) => {
  await getProduction(record!.id)
  return scheduleOf(actor, record!.id, input)
})
