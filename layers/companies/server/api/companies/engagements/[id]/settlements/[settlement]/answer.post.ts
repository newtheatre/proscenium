// Rules S5 and S6 (CO-32): a contact agrees a proposed settlement, or queries it with a note.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { answerInput, answerSettlement } from '../../../../../../settlement-flow'
import { requireSettlement } from '../../../../../../settlements'

export default defineRoute({
  ability: 'companies.settlement.answer',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: answerInput,
}, async (event, { input, actor, record, unit }) => {
  answerSettlement(unit, actor, await requireSettlement(getRouterParam(event, 'settlement', { decode: true }) ?? '', record!.id), input)
  return { answer: input.answer }
})
