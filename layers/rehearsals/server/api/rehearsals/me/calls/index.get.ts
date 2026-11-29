// V1, RH-31: the signed-in person's own calls, with their own times, place and running order.
import { defineRoute } from '#kit'
import { myCalls } from '../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ calls: await myCalls(actor.accountId!) }))
