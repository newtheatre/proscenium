// Cancels the dates of a series not yet started: from one of them on, or all (SP-21, rules R6 and R7).
// Staff cancelling someone else's dates say why, and the booker is sent their note (X5).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { notify } from '#modules/core'
import { cancelSeries } from '../../../../series'
import { datesWords } from '../../../../words'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ from: z.string().min(1).max(40).nullish(), note: z.string().trim().max(500).nullish() }).strict(), // not-policy: shape bound and the table's CHECK
}, async (event, { actor, input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true })!
  const done = await cancelSeries(unit.view(), actor, id, { from: input.from ?? null, note: input.note ?? null })
  if (!done.own && done.dates.length) {
    const variables = { ...await datesWords(done.dates[0]!, done.dates.at(-1)!), note: input.note! }
    await notify(unit.view(), 'spaces.booking-cancelled', { to: done.bookedFor, variables, dedupeKey: `series-cancelled:${id}:${done.dates[0]}`, subject: ['spaces.booking', done.dates[0]!] })
  }
  return { cancelled: done.cancelled }
})
