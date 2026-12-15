// Daily at 04:40: finished loans and closed faults past their periods lose personal details and notes (R5).
import { defineTask } from '#kit'
import { sweepRetention } from '../retention'

export default defineTask(async (unit) => {
  await sweepRetention(unit)
})
