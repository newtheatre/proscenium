// GV-29.4: Your actions: the reader's own open actions and those of the posts they hold today.
import { defineRoute } from '#kit'
import { openActions } from '../../../actions/rows'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ actions: actor.accountId ? await openActions({ ownerAccountId: actor.accountId }) : [] }))
