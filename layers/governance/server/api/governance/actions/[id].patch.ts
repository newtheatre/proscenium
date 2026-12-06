// GV-29, X4: a manager rewords an open action, moves its due date or gives it a new owner.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, requireAbility } from '#kit'
import { requireAction } from '../../../actions/rows'
import { actionPatch, changeAction } from '../../../actions/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: actionPatch,
}, async (event, { actor, input, unit }) => {
  const action = await requireAction(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAbility(actor, 'governance.meeting.manage', ['governance.body', action.bodyId])
  await changeAction(unit.view(), action, input)
  return { ok: true }
})
