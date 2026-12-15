// V1, RH-31: the signed-in person's own calls, with their own times, place and running order.
import { defineRoute } from '#kit'
import { feedSubscribed } from '#modules/calendar-feed'
import { myCalls } from '../../../../mine'

// `feed`: whether a calendar has fetched the person's address, so the page shows a link in place of the panel.
export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ calls: await myCalls(actor.accountId!), feed: await feedSubscribed(actor.accountId!) }))
