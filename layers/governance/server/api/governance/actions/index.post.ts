// GV-29.1: an action from a meeting and its item, or between meetings; its owner is told.
import { defineRoute, requireAbility } from '#kit'
import { actionInput, createAction } from '../../../actions/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: actionInput,
}, async (_event, { actor, input, unit }) => {
  await requireAbility(actor, 'governance.meeting.manage', ['governance.body', input.bodyId])
  return { id: await createAction(unit.view(), actor, input) }
})
