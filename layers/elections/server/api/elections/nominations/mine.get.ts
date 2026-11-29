// Screen 11: the signed-in person's own nominations and their states, with any reason for a rejection.
import { defineRoute } from '#kit'
import { nominationsFor } from '../../../nominations'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  return { nominations: await nominationsFor(actor.accountId!) }
})
