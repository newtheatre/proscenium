// EL-12 (N3): the nominee accepts or declines a nomination someone else made for them.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireContest } from '../../../../contests'
import { nominationAnswerInput } from '../../../../input'
import { answerNomination } from '../../../../nominate'
import { requireOwnNomination } from '../../../../nominations'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: nominationAnswerInput,
}, async (_event, { actor, record, input, unit }) => {
  const nomination = await requireOwnNomination(actor, record!.id)
  return answerNomination(unit.view(), nomination, await requireContest(nomination.contestId), input.answer === 'accept')
})
