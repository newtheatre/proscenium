// RH-15 for the planner (P1): what else takes the production's rooms in the week shown, read without
// blocking the week, as the unavailable strip is.
import type { RoomUsesWeek } from '../../shared/room-uses'

export function useRoomUses(productionId: () => string, week: () => string) {
  const read = useAPI<RoomUsesWeek>(() => `/api/rehearsals/productions/${encodeURIComponent(productionId())}/room-uses`, { query: { week: computed(week) }, lazy: true })
  return (day: string) => read.data.value?.days.find(d => d.day === day)?.uses ?? []
}
