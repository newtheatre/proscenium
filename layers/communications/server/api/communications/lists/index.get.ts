// COM-01: every list with how many are pending, subscribed and unsubscribed, archived ones last, and
// whether the viewer may make one.
import { can, defineRoute } from '#kit'
import { listsWithCounts } from '../../../lists'

export default defineRoute({ ability: 'communications.list.read', rateLimit: 'default' }, async (_event, { actor }) => ({
  lists: await listsWithCounts(),
  canManage: (await can(actor, 'communications.list.manage')).allowed,
}))
