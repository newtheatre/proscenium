// Screen 12, PP-22: the signed-in person's own entries.
import { defineRoute } from '#kit'
import { myEntries } from '../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({
  entries: actor.accountId ? await myEntries(actor.accountId) : [],
}))
