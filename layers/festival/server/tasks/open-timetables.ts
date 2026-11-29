// Every five minutes: announces each festival opening at a set time once that time has passed (FS-2).
import { defineTask } from '#kit'
import { openDue } from '../states'

export default defineTask(async (unit) => {
  await openDue(unit)
})
