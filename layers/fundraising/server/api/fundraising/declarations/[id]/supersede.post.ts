// G7: a new name or address replaces the declaration, which ends today.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { supersede, supersedeFields } from '../../../../declaration-records'

export default defineRoute({ ability: 'fundraising.declaration.manage', record: event => ['fundraising.declaration', getRouterParam(event, 'id')], rateLimit: 'write', idempotent: true, input: supersedeFields }, async (_event, { input, actor, record, unit }) =>
  supersede(unit.view(), actor, record!.id, input))
