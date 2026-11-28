// Daily: a current member whose credit was removed in core gets a hidden one back (PD-09).
import { defineTask } from '#kit'
import { restoreCredits } from '../team-follow'

export default defineTask(async (unit) => {
  await restoreCredits(unit)
})
