// Weekly: warns those who prepare claims of gifts close to their claim deadline (C6).
import { defineTask } from '#kit'
import { warnOfDeadline } from '../claim-deadline'

export default defineTask(async (unit) => {
  await warnOfDeadline(unit)
})
