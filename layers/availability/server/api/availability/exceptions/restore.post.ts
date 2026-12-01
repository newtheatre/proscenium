// Undoes removing one of my entries (lane B's review, A3): it comes back as it was.
import { defineRoute, refuse } from '#kit'
import { restoreException } from '../../../entries'
import { removedInput } from '../../../inputs'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: removedInput }, async (_event, { actor, input, unit }) => {
  if (input.accountId !== actor.accountId) refuse('availability.exception.not-found', 'There is no such entry of yours.', { status: 404 })
  await restoreException(unit.view(), input, null)
  return { restored: true }
})
