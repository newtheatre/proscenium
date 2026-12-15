// A festival's days (FS-6) and timetable columns (FE-12), each saved as a whole set: the rows not
// sent are removed and the rest written in one statement.
import { all, refuse } from '#kit'
import type { UnitView } from '#kit'
import { columns as columnsTable, days as daysTable } from './db/schema'
import { seasonById } from './festivals'
import type { FestivalRow } from './festivals'
import type { FestivalDay } from '../shared/festival'

export interface ColumnInput { spaceId: string, shortLabel: string | null, colour: string | null, shown: boolean }

/** FS-6: every day inside the season's dates, each once. */
export async function saveDays(unit: UnitView, row: FestivalRow, days: readonly FestivalDay[]): Promise<void> {
  const season = await seasonById(row.seasonId)
  const outside = days.find(d => d.operatingDay < season.startsOn || d.operatingDay > season.endsOn)
  if (outside) refuse('festival.day-outside-season', `${outside.operatingDay} is not one of the season's dates.`, { status: 422, remedy: `Choose days from ${season.startsOn} to ${season.endsOn}, or change the season's dates first.` })
  if (new Set(days.map(d => d.operatingDay)).size !== days.length) refuse('festival.day-repeated', 'A day is listed twice.', { status: 422 })
  unit.add({ sql: 'DELETE FROM festival_days WHERE festival_id = ?', params: [row.id] })
  if (days.length) unit.insertSet(daysTable, days.map(d => ({ festivalId: row.id, ...d })))
  unit.audit({ action: 'update', record: ['festival.festival', row.id], detail: { days: days.length } })
}

/** FE-12: columns in the order given, left to right. Only real spaces may be columns. */
export async function saveColumns(unit: UnitView, row: FestivalRow, columns: readonly ColumnInput[]): Promise<void> {
  const ids = columns.map(c => c.spaceId)
  if (new Set(ids).size !== ids.length) refuse('festival.column-repeated', 'A space is listed twice.', { status: 422 })
  const known = await all<{ id: string }>('SELECT id FROM core_spaces WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids))
  if (known.length !== ids.length) refuse('core.not-found', 'One of these spaces no longer exists.', { status: 404, remedy: 'Reload the page and try again.' })
  unit.add({ sql: 'DELETE FROM festival_columns WHERE festival_id = ?', params: [row.id] })
  if (columns.length) unit.insertSet(columnsTable, columns.map((c, sort) => ({ festivalId: row.id, spaceId: c.spaceId, shortLabel: c.shortLabel, colour: c.colour, shown: c.shown, sort })))
  unit.audit({ action: 'update', record: ['festival.festival', row.id], detail: { columns: columns.length } })
}
