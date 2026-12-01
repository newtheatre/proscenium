// RH-20 (rule F1): closes the team's availability request, which stops its reminders.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { closeAsk } from '../../../../../availability-grid'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit }) => {
  await closeAsk(unit.view(), getRouterParam(event, 'id')!)
  return { closed: true }
})
