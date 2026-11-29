// PD-42: the add and change forms' warning: what this position needs that this person lacks. Never a refusal.
import { getQuery, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requirePosition } from '../../../../positions'
import { candidateGaps } from '../../../../training'

const query = z.object({ accountId: z.string().min(1), positionId: z.string().min(1) })

export default defineRoute({
  ability: 'productions.team.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record }) => {
  const q = query.parse(getQuery(event))
  return { gaps: await candidateGaps(record!.id, q.accountId, await requirePosition(q.positionId)) }
})
