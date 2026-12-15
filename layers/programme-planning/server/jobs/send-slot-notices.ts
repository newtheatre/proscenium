// N1, N4: a published plan's acts told what is owed them: all at once after the publish, otherwise once each
// change has settled, coming back while any is still gathering. With sending manual it does nothing (N5).
import { defineJob, first, useSetting } from '#kit'
import { sendGathered } from '../notices'

export default defineJob<{ planId: string, published?: boolean }>(async (payload, unit) => {
  if (await useSetting('programme-planning.notices.send') === 'manual') return
  if (!await first('SELECT 1 FROM programme_planning_plans WHERE id = ? AND state = \'published\'', payload.planId)) return
  const gather = payload.published ? 0 : Number(await useSetting('programme-planning.notices.gather'))
  const wait = await sendGathered(unit, payload.planId, gather)
  if (wait !== null) unit.enqueue('programme-planning.send-slot-notices', { planId: payload.planId }, { delay: wait })
})
