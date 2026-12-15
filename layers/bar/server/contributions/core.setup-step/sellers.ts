// Setup: done once someone besides the Owner may sell at the bar (the Owner holds every ability, so counts once),
// and everyone who may sell may also take the money: open a till session and confirm a card payment.
import { holdersOf } from '#modules/core'

async function sellersTakeMoney(): Promise<boolean> {
  const sellers = await holdersOf('bar.sale.sell')
  if (sellers.length <= 1) return false
  const opens = new Set(await holdersOf('payments.session.open'))
  const attests = new Set(await holdersOf('payments.attempt.attest'))
  return sellers.every(id => opens.has(id) && attests.has(id))
}

export default {
  to: '/console/people/grants',
  required: false,
  order: 63, // not-policy: its place on the checklist
  done: sellersTakeMoney,
}
