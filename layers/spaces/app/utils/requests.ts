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
