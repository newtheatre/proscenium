// Screen 11 and the members' home card (EL-34): elections open to the person, and where they have voted.
import { defineRoute } from '#kit'
import { openElectionsFor, votedIn } from '../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const [open, voted] = await Promise.all([openElectionsFor(actor.accountId!), votedIn(actor.accountId!)])
  return { open, voted }
})
