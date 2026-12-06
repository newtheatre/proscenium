// Archives a saved report, naming the schedules it pauses and the posts it is pinned to, or brings it
// back with { archived: false } for the toast's Undo, resuming the schedules named in `resume` (REP-13).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setArchived } from '../../../../definitions'
import { resumeArchived } from '../../../../schedules'
import { pinnedPosts } from '../../../../pins'

const SCHEDULES_MAX = 200 // not-policy: a bound on the ids one toast sends back

export default defineRoute({ ability: 'reports.report.create', rateLimit: 'default', input: z.object({ archived: z.boolean(), resume: z.array(z.string()).max(SCHEDULES_MAX).optional() }) }, async (event, { actor, input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true })!
  const { paused } = await setArchived(unit.view(), actor, id, input.archived)
  if (!input.archived && input.resume?.length) await resumeArchived(unit.view(), id, input.resume)
  return { ok: true, paused, pinned: input.archived ? await pinnedPosts(id) : [] }
})
