// Opens a floating tab under a name at an outlet (BAR-24).
import { defineRoute } from '#kit'
import { openTabInput } from '../../../input'
import { openFloatingTab } from '../../../tabs'

export default defineRoute({ ability: 'bar.tab.open', rateLimit: 'write', input: openTabInput }, async (_event, { unit, input }) => ({ id: await openFloatingTab(unit, input) }))
