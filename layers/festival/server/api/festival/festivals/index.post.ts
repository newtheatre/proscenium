// FE-01, FS-1: make a season a festival. A second one for the same season is refused.
import { defineRoute } from '#kit'
import { createFestival } from '../../../festivals'
import { createInput } from '../../../inputs'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: createInput }, async (_event, { input, actor, unit }) => createFestival(unit, actor, input.seasonId))
