// FH-18: the on-shift bar while the person's shift window is open, from the same read as the
// front-of-house.on-shift fact, so the bar and the authority it names cannot disagree.
import { first, useSetting } from '#kit'
import { localParts } from '#kit/clock'
import type { OnShiftBarSource } from '#modules/core'
import { onShift } from '../../authority'

export default {
  async bar(actor) {
    if (!actor.accountId) return null
    const held = await onShift(actor.accountId)
    if (!held.holds || !held.performanceId || !held.assignmentId || !held.until) return null
    const row = await first<{ title: string | null, duty: string, call_at: number }>(
      `SELECT coalesce(p.title, s.title) AS title, d.name AS duty, s.call_at
         FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id JOIN front_of_house_duties d ON d.id = s.duty_id
         LEFT JOIN core_performances f ON f.id = s.performance_id LEFT JOIN core_productions p ON p.id = f.production_id
        WHERE a.id = ?`, held.assignmentId)
    if (!row) return null
    const at = localParts(row.call_at, await useSetting('core.locale.time-zone') as string)
    const call = `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`
    return { performanceId: held.performanceId, label: 'front-of-house.on-shift-bar.title', params: { duty: row.duty, title: row.title ?? '', call }, until: held.until, to: `/live/front-of-house/${held.performanceId}` }
  },
} satisfies OnShiftBarSource
