// Offered slots (PP-17, rule P4): a run of operating days and start times on chosen weekdays, held as
// core's run presets hold them, so a slot can start from one. Shared so the editor can count as it goes.
export interface SlotPattern { days: number[], times: string[] }
export interface OfferedSlot { id: string, label: string, spaceId: string, space: string, venue: string, firstDay: string, lastDay: string, pattern: SlotPattern[], takes: number, taken: number, performances: number }

export const SLOT_LIMITS = { label: 60, takes: 20, days: 400 } // not-policy: the columns' bounds, and a run's longest span in core
const DAY = 86_400_000 // not-policy: milliseconds in a day

/** Each date and start time the pattern gives from the first day to the last, in order. Weekdays are ISO, 1 is Monday. */
export function slotTimes(firstDay: string, lastDay: string, pattern: SlotPattern[]): { date: string, time: string }[] {
  const start = Date.parse(`${firstDay}T00:00:00Z`)
  const end = Date.parse(`${lastDay}T00:00:00Z`)
  if (!(end >= start) || (end - start) / DAY > SLOT_LIMITS.days) return []
  const byDay = new Map<number, Set<string>>()
  for (const line of pattern) for (const d of line.days) for (const time of line.times) byDay.set(d, (byDay.get(d) ?? new Set()).add(time))
  const out: { date: string, time: string }[] = []
  for (let at = start; at <= end; at += DAY) {
    const d = new Date(at)
    for (const time of [...byDay.get(d.getUTCDay() || 7) ?? []].sort()) out.push({ date: d.toISOString().slice(0, 10), time }) // not-policy: Sunday is 7, ISO style
  }
  return out
}
