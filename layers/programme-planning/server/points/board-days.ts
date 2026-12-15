// Contract for programme-planning.board-days (PP-29): the days a season's board offers, with labels,
// such as a festival's own days. Nothing for an ordinary season, whose board runs over its plan's dates.

export interface BoardDayChoice { day: string, label: string | null }

export interface BoardDays {
  /** The season's days in order, or null when this contributor has nothing to say about it. Reads only. */
  daysFor: (seasonId: string) => Promise<BoardDayChoice[] | null>
}
