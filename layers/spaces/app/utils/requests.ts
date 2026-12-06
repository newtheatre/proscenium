// A7: a series is one request, shown once at its soonest waiting date with how many of its dates wait.
export function onePerSeries<T extends { id: string, seriesId: string | null }>(rows: readonly T[]): (T & { dates: number })[] {
  const counts = new Map<string, number>()
  for (const r of rows) if (r.seriesId) counts.set(r.seriesId, (counts.get(r.seriesId) ?? 0) + 1)
  const seen = new Set<string>()
  return rows.filter((r) => {
    if (!r.seriesId) return true
    if (seen.has(r.seriesId)) return false
    seen.add(r.seriesId)
    return true
  }).map(r => ({ ...r, dates: r.seriesId ? counts.get(r.seriesId) ?? 1 : 1 }))
}

export type Urgency = 'notice' | 'week' | 'later'

// SP-25: inside the notice (the server's `urgent`), starting before `weekEnds` (the day after the
// theatre's week), or later; soonest first in each, and a group with nothing in it left out.
export function byUrgency<T extends { startsAt: number, urgent: boolean }>(rows: readonly T[], dayOf: (ms: number) => string, weekEnds: string): { id: Urgency, rows: T[] }[] {
  const of = (r: T): Urgency => r.urgent ? 'notice' : dayOf(r.startsAt) < weekEnds ? 'week' : 'later'
  return (['notice', 'week', 'later'] as const).map(id => ({ id, rows: rows.filter(r => of(r) === id) })).filter(g => g.rows.length)
}
