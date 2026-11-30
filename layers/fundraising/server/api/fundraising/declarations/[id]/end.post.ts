// G8: ends a declaration for the donor, from today or later, or as entered in error.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { endDeclaration, endFields } from '../../../../declaration-records'

export default defineRoute({ ability: 'fundraising.declaration.manage', record: event => ['fundraising.declaration', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', idempotent: true, input: endFields }, async (_event, { input, actor, record, unit }) =>
  endDeclaration(unit.view(), actor, record!.id, input))
