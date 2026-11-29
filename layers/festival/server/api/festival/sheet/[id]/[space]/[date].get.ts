// C5: one venue-day sheet, read live (VD-2 to VD-5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalById, seasonById } from '../../../../../festivals'
import { sheetOf } from '../../../../../sheets'

export default defineRoute({ ability: 'festival.sheet.view', rateLimit: 'default' }, async (event, { actor }) => {
  const row = await festivalById(getRouterParam(event, 'id', { decode: true }))
  const season = await seasonById(row.seasonId)
  return sheetOf(actor, { id: row.id, seasonId: row.seasonId, name: season.name }, getRouterParam(event, 'space', { decode: true }) ?? '', getRouterParam(event, 'date', { decode: true }) ?? '')
})
