// PD-15: done, not needed (with a reason) or reopened. Owners tick their own; the service refuses another's.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireTask, tickInput, tickTask } from '../../../../../tasks'

export default defineRoute({
  ability: 'productions.task.work',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: tickInput,
}, async (event, { actor, input, record, unit }) => {
  await tickTask(unit.view(), actor, await requireTask(record!.id, getRouterParam(event, 'task')!), input)
  return { ok: true }
})
