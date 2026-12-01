// PP-24: what shortening `retention.unsuccessful` would delete, for the settings page's confirmation.
import { z } from 'zod'
import { defineRoute, first, nowMs, wordsFrom } from '#kit'
import catalogue from '../../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  rateLimit: 'default',
  input: z.object({ value: z.coerce.number().int().min(0) }),
}, async (_event, { input }) => {
  const before = nowMs() - input.value * 1000 // not-policy: settings are seconds
  const found = await first<{ n: number }>('SELECT count(*) AS n FROM programme_planning_entries WHERE state IN (\'declined\', \'withdrawn\') AND decided_at < ?', before)
  const count = found?.n ?? 0
  return { notes: { [String(input.value)]: count ? say('programme-planning.retention.notes.going', { count }) : say('programme-planning.retention.notes.none') } }
})
