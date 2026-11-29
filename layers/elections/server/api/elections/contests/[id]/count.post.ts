// EL-09: the returning officer counts a contest once voting has closed; a tie it cannot break waits for a lot.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { countContest } from '../../../../count'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { actor, record, unit }) => countContest(unit.view(), actor, record!.id))
