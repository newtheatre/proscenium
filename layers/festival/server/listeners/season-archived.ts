// FS-4: a season archived archives its festival, whatever state the festival was in.
import { defineListener } from '#kit'
import { archiveWithSeason } from '../states'

export default defineListener(async (event, unit) => {
  await archiveWithSeason(unit, String(event.payload.seasonId))
})
