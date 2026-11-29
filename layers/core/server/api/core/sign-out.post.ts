// Sign out of this browser.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sessionOf } from '../../identity/guards'
import { endCurrentSession } from '../../identity/sessions'

export default defineRoute({ practice: 'refuse', ability: 'signed-in', rateLimit: 'write', input: z.object({}) }, async (event, { unit }) => {
  const session = await sessionOf(event)
  endCurrentSession(unit, event, session.id)
  unit.audit({ action: 'state', record: ['core.account', session.accountId], detail: { signedOut: session.id } })
  return { signedOut: true }
})
