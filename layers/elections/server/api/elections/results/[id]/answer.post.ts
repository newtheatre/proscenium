// EL-25, D4: the returning officer dismisses a result's challenges, recounts its contest, or sets it aside.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { answerChallenge } from '../../../../challenges'
import { answerInput } from '../../../../input'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.result', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: answerInput,
}, async (_event, { actor, record, input, unit }) => answerChallenge(unit.view(), actor, record!.id, input))
