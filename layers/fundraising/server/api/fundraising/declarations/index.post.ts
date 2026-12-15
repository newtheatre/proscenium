// FR-24: a signed paper declaration entered by staff.
import { defineRoute } from '#kit'
import { enterPaper, paperFields } from '../../../declaration-records'

export default defineRoute({ ability: 'fundraising.declaration.manage', rateLimit: 'write', idempotent: true, input: paperFields }, async (_event, { input, actor, unit }) =>
  enterPaper(unit.view(), actor, input))
