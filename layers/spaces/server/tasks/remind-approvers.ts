// Daily: one message to each approver counting the requests they may decide that have waited longer
// than spaces.requests.remind-after (rule A5), a series once (A7). Keyed by the day, so a second run sends nothing.
import { all, defineTask, localDate, nowMs, useSetting } from '#kit'
import { holdersOf, notify } from '#modules/core'

const SECOND = 1000 // not-policy: settings are whole seconds

export default defineTask(async (unit) => {
  const at = nowMs()
  const after = (await useSetting('spaces.requests.remind-after') as number) * SECOND
  const old = await all<{ id: string, booked_for: string, series_id: string | null }>('SELECT id, booked_for, series_id FROM spaces_bookings WHERE state = \'requested\' AND starts_at > ? AND created_at <= ? ORDER BY starts_at', at, at - after)
  if (!old.length) return
  const waiting = new Map<string, Set<string>>()
  for (const r of old) {
    for (const approver of await holdersOf('spaces.booking.decide', ['spaces.booking', r.id])) {
      if (approver !== r.booked_for) waiting.set(approver, (waiting.get(approver) ?? new Set()).add(r.series_id ?? r.id))
    }
  }
  const day = await localDate(at)
  const to = [...waiting].map(([accountId, requests]) => ({ accountId, variables: { count: String(requests.size) }, dedupeKey: `waiting:${accountId}:${day}` }))
  if (to.length) await notify(unit, 'spaces.requests-waiting', { to })
})
