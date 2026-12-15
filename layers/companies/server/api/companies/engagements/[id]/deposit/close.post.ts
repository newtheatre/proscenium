// CO-35, rules M3 and E5: gives the deposit back, less what the settlement kept, or keeps a cancelled engagement's.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { closeDeposit, closeInput } from '../../../../../deposits'

export default defineRoute({
  ability: 'companies.deposit.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: closeInput,
}, async (_event, { input, actor, record, unit }) => closeDeposit(unit.view(), actor, record!.id, input))
