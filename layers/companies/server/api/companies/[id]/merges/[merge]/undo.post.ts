// Rule G5 and CO-10: undoes a merge into this company within companies.merges.undo-for.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireMerge, undoMerge } from '../../../../../merges'

export default defineRoute({
  ability: 'companies.company.merge',
  record: event => ['companies.company', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (event, { actor, record, unit }) => {
  await undoMerge(unit, actor, await requireMerge(getRouterParam(event, 'merge') ?? '', record!.id))
  return { undone: true }
})
