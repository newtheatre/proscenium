// EL-03: stand an official down; their authority over the election ends with it.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../../../elections'
import { standDown } from '../../../../../officials'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (event, { record, unit }) => {
  await standDown(unit.view(), await requireElection(record!.id), getRouterParam(event, 'official') ?? '')
  return { ok: true }
})
