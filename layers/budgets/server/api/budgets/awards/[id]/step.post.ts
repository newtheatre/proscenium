// Moves an award on (BC-38, part 3): offer, withdraw with a note, record the company's answer, or close.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { moveAward, requireAward } from '../../../../awards'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ step: z.enum(['offer', 'withdraw', 'accept', 'decline', 'close']), note: z.string().trim().max(500).nullable().default(null) }).strict(), // not-policy: the column's bound
}, async (_event, { input, actor, record, unit }) => {
  await moveAward(unit.view(), actor, await requireAward(record!.id), { step: input.step, note: input.note || null })
  return { awardId: record!.id }
})
