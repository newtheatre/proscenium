// A bookable's week of opening hours as the hours editor holds it: each weekday (1 Monday to 7 Sunday)
// a list of spans. Stored hours close at "24:00" for midnight; the time boxes show that as "00:00".
export interface Span { opensAt: string, closesAt: string }
export interface StoredHours { weekday: number, opensAt: string, closesAt: string }
export type Week = Record<number, Span[]>

/** The stored hours as a week, every weekday present. */
export function weekOf(hours: StoredHours[]): Week {
  const week: Week = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] }
  for (const h of hours) week[h.weekday]?.push({ opensAt: h.opensAt, closesAt: h.closesAt === '24:00' ? '00:00' : h.closesAt })
  return week
}

/** The week as the route stores it. */
export function hoursOf(week: Week): StoredHours[] {
  return Object.entries(week).flatMap(([day, spans]) => spans.map(s => ({ weekday: Number(day), opensAt: s.opensAt, closesAt: s.closesAt === '00:00' ? '24:00' : s.closesAt })))
}

/** Whether two sets of stored hours hold the same spans, in any order. */
export function sameHours(a: StoredHours[], b: StoredHours[]): boolean {
  const key = (hours: StoredHours[]) => hours.map(h => `${h.weekday}-${h.opensAt}-${h.closesAt}`).sort().join()
  return key(a) === key(b)
}

/** The week with one day's spans copied to the other days named. */
export function copyDay(week: Week, from: number, to: number[]): Week {
  const next = { ...week }
  for (const day of to) if (day !== from) next[day] = (week[from] ?? []).map(s => ({ ...s }))
  return next
}
