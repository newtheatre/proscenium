// Rules S5 and S6 (CO-32): a contact agrees a proposed settlement, or queries it with a note.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { answerInput, answerSettlement } from '../../../../../../settlement-flow'
import { requireSettlement } from '../../../../../../settlements'

export default defineRoute({
  ability: 'companies.settlement.answer',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: answerInput,
}, async (event, { input, actor, record, unit }) => {
  answerSettlement(unit, actor, await requireSettlement(getRouterParam(event, 'settlement') ?? '', record!.id), input)
  return { answer: input.answer }
})
