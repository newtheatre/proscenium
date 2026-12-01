// What a self-service outlet offers the holder (S18), at a price list they may use.
import { defineRoute } from '#kit'
import { selfMenu, selfMenuInput } from '../../../self-service'

export default defineRoute({ ability: 'bar.tab.hold', rateLimit: 'default', input: selfMenuInput }, async (_event, { actor, input }) => await selfMenu(actor, input))
