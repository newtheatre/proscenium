// S13: the productions I am on now, each with the positions I hold there.
import { defineRoute } from '#kit'
import { myProductions } from '../../workspace'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ productions: actor.accountId ? await myProductions(actor.accountId) : [] }))
