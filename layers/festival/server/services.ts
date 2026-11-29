// What a theatre's own module may import as #modules/festival (spec part 4).
import { first } from '#kit'
import { daysOf } from './festivals'
import type { FestivalDay, FestivalState } from '../shared/festival'

/** The festival for a season, or null. */
export async function festivalOf(seasonId: string): Promise<{ id: string, state: FestivalState } | null> {
  return first<{ id: string, state: FestivalState }>('SELECT id, state FROM festival_festivals WHERE season_id = ?', seasonId)
}

/** A festival's days with their labels and grid bounds, in order. */
export async function festivalDays(festivalId: string): Promise<FestivalDay[]> {
  return daysOf(festivalId)
}

export type { FestivalDay, FestivalState }
export type { Headcount, HeadcountFigures } from './points/headcount'
export type { ToldElsewhere } from './points/told-elsewhere'
export type { SheetCell, SheetSection } from './points/sheet-section'
