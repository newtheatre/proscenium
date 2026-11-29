// COM-01: every list with how many are pending, subscribed and unsubscribed, archived ones last.
import { defineRoute } from '#kit'
import { listsWithCounts } from '../../../lists'

export default defineRoute({ ability: 'communications.list.read', rateLimit: 'default' }, async () => ({ lists: await listsWithCounts() }))
