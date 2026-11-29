// GV-29: every action of the bodies whose meetings the reader manages, open and overdue first.
import { defineRoute } from '#kit'
import { actionsOfBodies, managedBodies } from '../../../actions/rows'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => {
  const bodies = await managedBodies(actor)
  return { bodies, actions: bodies.length ? await actionsOfBodies(bodies.map(b => b.id)) : [] }
})
