// Daily: plans whose season is over close (U8).
import { defineTask } from '#kit'
import { closeEnded } from '../closing'

export default defineTask(async (unit) => {
  await closeEnded(unit)
})
