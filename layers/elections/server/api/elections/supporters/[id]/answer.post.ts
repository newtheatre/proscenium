// EL-13 (N4, N5): the person asked confirms or declines; enough confirmed submits the nomination.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { nominationAnswerInput } from '../../../../input'
import { answerSupport, requireOwnRequest } from '../../../../supporters'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: nominationAnswerInput,
}, async (_event, { actor, record, input, unit }) => {
  return answerSupport(unit.view(), await requireOwnRequest(actor, record!.id), input.answer === 'accept')
})
