// Your posts (GV-22): the signed-in person's terms, current and past, how each is listed, and the
// handover packs they take over, which an incoming holder with no console access opens from here.
import { defineRoute } from '#kit'
import { incomingPacks } from '../../handover/packs'
import { myTerms } from '../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({
  terms: actor.accountId ? await myTerms(actor.accountId) : [],
  handovers: await incomingPacks(actor),
}))
