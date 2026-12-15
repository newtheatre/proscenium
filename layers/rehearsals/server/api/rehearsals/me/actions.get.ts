// R2: the open actions from sent rehearsal reports for the departments the signed-in person leads.
import { defineRoute } from '#kit'
import { openActions } from '../../../actions'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ actions: await openActions(actor.accountId!) }))
