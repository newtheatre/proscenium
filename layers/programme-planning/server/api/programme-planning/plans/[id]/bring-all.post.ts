// R2: bring every draft production of the season onto the board at once, each as rule E2 brings one.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { bringAll, requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.entry.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { record, unit }) => ({ brought: await bringAll(unit, await requirePlan(record!.id)) }))
