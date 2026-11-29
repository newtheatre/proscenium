// F2 for the planner (P1): who is busy over each day's usual call time in the week shown, read
// without blocking the week, so a slow read never holds the calls back.
import type { StripWeek } from '../../shared/strip'

export function useAwayStrip(productionId: () => string, week: () => string) {
  const strip = useAPI<StripWeek>(() => `/api/rehearsals/productions/${encodeURIComponent(productionId())}/unavailable`, { query: { week: computed(week) }, lazy: true })
  return (day: string) => strip.data.value?.days.find(d => d.day === day)?.people ?? []
}
