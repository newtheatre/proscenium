// CO-30 and CO-31, rules S1 to S4: works out a new draft version from the ledger and the accepted agreement.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireEngagement } from '../../../../engagements'
import { prepareInput, prepareSettlement } from '../../../../settlement-draft'

export default defineRoute({
  ability: 'companies.settlement.prepare',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: prepareInput,
}, async (_event, { input, actor, record, unit }) => prepareSettlement(unit, actor, await requireEngagement(record!.id), input))
