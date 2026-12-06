// PD-14: a task added by hand, owned by a position or a person.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { getProduction } from '#modules/core'
import { addTask, taskInput } from '../../../../tasks'

export default defineRoute({
  ability: 'productions.task.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: taskInput,
}, async (_event, { actor, input, record, unit }) => {
  await getProduction(record!.id)
  return { id: await addTask(unit.view(), actor, record!.id, input) }
})
