// Setup: done once someone besides the Owner may sell at the bar (the Owner holds every ability, so counts once).
import { holdersOf } from '#modules/core'

export default {
  to: '/console/people/grants',
  required: false,
  order: 63, // not-policy: its place on the checklist
  done: async () => (await holdersOf('bar.sale.sell')).length > 1,
}
