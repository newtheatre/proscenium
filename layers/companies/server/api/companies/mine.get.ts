// Your companies (CO-08, CO-49): the engagements of the companies the person signed in acts for, with what they
// owe, and the companies they may ask complimentary tickets for.
import { defineRoute } from '#kit'
import { myCompTickets } from '../../comp-asks'
import { myEngagements } from '../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const [engagements, tickets] = await Promise.all([myEngagements(actor.accountId!), myCompTickets(actor.accountId!)])
  return { engagements, tickets }
})
