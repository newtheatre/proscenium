// The holder adds what they took to their own staff tab (S18, BAR-27).
import { defineRoute } from '#kit'
import { selfCharge, selfChargeInput } from '../../../self-service'

export default defineRoute({ ability: 'bar.tab.hold', rateLimit: 'write', input: selfChargeInput }, async (_event, { unit, input }) => await selfCharge(unit, input))
