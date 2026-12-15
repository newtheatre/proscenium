// Daily at 04:30, after the show night rolls over: estimated royalty lines follow the box office (PD-26).
import { defineTask } from '#kit'
import { estimateRoyalties } from '../licence-return'
import { licencesOf } from '../licences'

export default defineTask(async (unit) => {
  await estimateRoyalties(unit, licencesOf)
})
