// CO-35, rule M2: records the deposit received, through Payments, into deposits held.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { takeDeposit, takeInput } from '../../../../deposits'

export default defineRoute({
  ability: 'companies.deposit.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: takeInput,
}, async (_event, { input, actor, record, unit }) => takeDeposit(unit.view(), actor, record!.id, input))
