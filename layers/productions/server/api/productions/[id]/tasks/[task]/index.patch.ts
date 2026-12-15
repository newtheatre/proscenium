// PD-14: change a task. A typed date pins it, so moving performances leaves it where it is.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeTask, requireTask, taskPatch } from '../../../../../tasks'

export default defineRoute({
  ability: 'productions.task.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: taskPatch,
}, async (event, { input, record, unit }) => {
  await changeTask(unit.view(), await requireTask(record!.id, getRouterParam(event, 'task')!), input)
  return { ok: true }
})
