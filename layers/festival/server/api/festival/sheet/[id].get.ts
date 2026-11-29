// C4: a festival's venue-day sheets, by day and space (VD-1).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalById, seasonById } from '../../../festivals'
import { listSheets } from '../../../sheets'

export default defineRoute({ ability: 'festival.sheet.view', rateLimit: 'default' }, async (event) => {
  const row = await festivalById(getRouterParam(event, 'id'))
  const season = await seasonById(row.seasonId)
  return { festivalId: row.id, festival: season.name, sheets: await listSheets(row.id, row.seasonId) }
})
