// Save the rows a person pins to the top of their console sidebar, as one ordered list (UI-49).
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { navigationFor } from '../../../interface/navigation'
import { savePins } from '../../../interface/pins'
import { isEntitled } from '../../../interface/viewer'

// Bounds on the body alone; the service holds the list to the setting's value.
const MOST_PINS = 20 // not-policy: the setting's own maximum
const LONGEST_ID = 120 // not-policy: far longer than any entry id

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({ pins: z.array(z.string().min(1).max(LONGEST_ID)).max(MOST_PINS) }).strict(),
}, async (_event, { input, unit, actor }) => {
  // Someone with no console answers exactly as a missing page, as the menu does.
  if (!(await isEntitled(actor, 'console'))) return refuse('core.not-found', 'There is nothing here.', { status: 404 })
  const { groups } = await navigationFor(actor, 'console')
  await savePins(unit, { accountId: actor.accountId!, groups, pins: input.pins })
  unit.audit({ action: 'update', record: ['core.account', actor.accountId!], detail: { pins: input.pins.length } })
  return { pins: input.pins }
})
