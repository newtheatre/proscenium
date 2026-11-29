// PP-06 and rules U3 to U7: every draft placement scheduled, or none, against the version and count reviewed.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../plans'
import { publish } from '../../../../publish'

export default defineRoute({
  ability: 'programme-planning.plan.publish',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ version: z.number().int(), count: z.number().int().min(0) }),
}, async (_event, { input, record, unit, actor }) => ({ scheduled: await publish(unit, await requirePlan(record!.id), input, actor) }))
