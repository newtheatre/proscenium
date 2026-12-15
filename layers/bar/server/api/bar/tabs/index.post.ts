// Opens a floating tab under a name at an outlet (BAR-24), and with a basket charges it in the same batch (ruling 16).
import { defineRoute } from '#kit'
import { openTabInput } from '../../../input'
import { openAndCharge } from '../../../tabs'

export default defineRoute({ ability: 'bar.tab.open', rateLimit: 'write', input: openTabInput }, async (_event, { unit, input }) => await openAndCharge(unit, input))
