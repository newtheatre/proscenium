// Rule M4 (CO-34): records money paid against an approved settlement while Invoices is off.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { paymentInput, recordPayment } from '../../../../settlement-flow'
import { requireSettlement } from '../../../../settlements'

export default defineRoute({
  ability: 'companies.settlement.record-payment',
  record: event => ['companies.settlement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: paymentInput,
}, async (_event, { input, actor, record, unit }) => recordPayment(unit, actor, await requireSettlement(record!.id), input))
