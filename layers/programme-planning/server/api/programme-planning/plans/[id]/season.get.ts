// Screen 4: the plan's Season view, spaces against every day of the plan.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../plans'
import { seasonView } from '../../../../season'

export default defineRoute({
  ability: 'programme-planning.plan.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: z.object({}),
}, async (_event, { record }) => seasonView(await requirePlan(record!.id)))
