// Contract for festival.sheet-section (spec part 4, VD-3): a module's table on a venue-day sheet, such
// as Front of house's crew on shift or Box office's door counts. Plain cells, so the sheet prints.

export type SheetCell = string | number | null

export interface SheetSection {
  /** The section's heading, and each column's, as translation keys. */
  label: string
  columns: readonly string[]
  /** Who may see it: the sheet leaves it out without a trace for anyone else (VD-3). */
  ability: string
  order?: number
  /** The rows for one space on one operating day. Reads only, in one bounded statement or two. */
  rows: (spaceId: string, operatingDay: string) => Promise<SheetCell[][]>
}
