// Screen 10, N5: Tell acts. Everything owed is sent now, gathering or not, against the count the dialog showed;
// an act with nobody to tell stays owed.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { dueNotices, sendNotice } from '../../../../notices'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.plan.publish',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ count: z.number().int().min(0) }),
}, async (_event, { input, record, unit, actor }) => {
  const plan = await requirePlan(record!.id)
  if (plan.state !== 'published') refuse('programme-planning.notice.unpublished', 'Acts are told once the plan is published.', { status: 409, remedy: 'Publish the plan first.' })
  const reachable = (await dueNotices(plan.id)).filter(n => n.recipients.length)
  if (reachable.length !== input.count) refuse('programme-planning.notice.changed', `${reachable.length} acts are owed a word now, not ${input.count}.`, { status: 409, remedy: 'Look again at who will be told, then send.' })
  for (const notice of reachable) await sendNotice(unit, notice, actor.accountId ?? null)
  return { sent: reachable.length }
})
