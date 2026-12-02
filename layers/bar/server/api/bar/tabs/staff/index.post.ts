// The staff tab of a person picked at the till, opened if they have none and may hold one (part 3).
import { defineRoute } from '#kit'
import { staffTabInput } from '../../../../input'
import { staffTabOf } from '../../../../tabs'

export default defineRoute({ ability: 'bar.tab.open', rateLimit: 'write', input: staffTabInput }, async (_event, { unit, input }) => ({ id: (await staffTabOf(unit, input.accountId)).id }))
