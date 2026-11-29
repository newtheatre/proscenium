// GV-29.3, X2: the owner, a holder of the owning post or a manager marks it done or dropped, once.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { mayClose, requireAction } from '../../../../actions/rows'
import { closeAction, closeInput } from '../../../../actions/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: closeInput,
}, async (event, { actor, input, unit }) => {
  const action = await requireAction(getRouterParam(event, 'id', { decode: true }) ?? '')
  if (!await mayClose(actor, action)) refuse('core.access.denied', 'Only the action\'s owner or whoever runs the body\'s meetings can close it.', { status: 403 })
  closeAction(unit.view(), actor, action, input)
  return { ok: true }
})
