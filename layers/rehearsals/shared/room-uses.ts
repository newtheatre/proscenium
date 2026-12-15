// The planner's room uses (P1; RH-15): what else takes a room the production rehearses in, from
// Occupancy, with the label the reader may see (rule O2); null shows as "Busy".
export interface RoomUse { bookableId: string, room: string, kind: string, from: number, to: number, label: string | null }
export interface RoomUsesWeek { days: { day: string, uses: RoomUse[] }[] }
