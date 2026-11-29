// A festival's attendance (C6, FE-23, AT-2): Box office's door figures and Festival's stars, by
// day, space, collection and production, with totals. Festival stores no count.

export const BREAKDOWNS = ['day', 'space', 'collection', 'production'] as const
export type AttendanceBreakdown = typeof BREAKDOWNS[number]

export interface AttendanceRow {
  key: string
  label: string
  /** Tickets scanned at the door; null when the figure cannot be read. */
  admitted: number | null
  /** People counted in with the door counter. */
  countedIn: number | null
  stars: number | null
}

export interface AttendanceView {
  festivalId: string
  festival: string
  from: string | null
  to: string | null
  /** AT-3: whether the door's figures could be read. */
  doors: 'ok' | 'module-off' | 'unavailable'
  tables: Record<AttendanceBreakdown, AttendanceRow[]>
  total: AttendanceRow
}
