// A company contact accepts or declines an offered award, with an optional note (BC-39).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { answerAward, requireMyAward } from '../../../../awards-mine'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({ answer: z.enum(['accept', 'decline']), note: z.string().trim().max(500).nullable().default(null) }).strict(), // not-policy: the column's bound
}, async (event, { actor, input, unit }) => {
  const award = await requireMyAward(actor, getRouterParam(event, 'id', { decode: true }))
  await answerAward(unit.view(), actor, award, { answer: input.answer, note: input.note || null })
  return { awardId: award.id }
})
