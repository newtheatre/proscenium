// Your posts (GV-22): the signed-in person's terms, current and past, and how each is listed.
import { defineRoute } from '#kit'
import { myTerms } from '../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ terms: actor.accountId ? await myTerms(actor.accountId) : [] }))
