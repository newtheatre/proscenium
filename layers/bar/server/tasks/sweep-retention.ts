// Daily: erases descriptions of people refused once their register rows pass the retention period,
// and the names and addresses on bar tabs closed for longer than theirs.
import { defineTask } from '#kit'
import { sweep } from '../age-checks'
import { sweepTabNames } from '../tab-records'

export default defineTask(async (unit) => {
  await sweep(unit)
  await sweepTabNames(unit)
})
