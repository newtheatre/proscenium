// FS-2: a with-plan festival whose programme went up while its season was a draft opens when the season is published.
import { defineListener } from '#kit'
import { openWithSeason } from '../states'

export default defineListener(async (event, unit) => {
  await openWithSeason(unit, String(event.payload.seasonId))
})
