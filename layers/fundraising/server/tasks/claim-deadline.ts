// Weekly: marks gifts past their claim deadline too late (G1), then warns of those close to it (C6).
import { defineTask } from '#kit'
import { expireGifts, warnOfDeadline } from '../claim-deadline'

export default defineTask(async (unit) => {
  await expireGifts(unit)
  await warnOfDeadline(unit)
})
