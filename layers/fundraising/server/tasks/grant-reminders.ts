// Daily: the lead is reminded once of a funder's deadline and of each report coming due (GR1, GR6).
import { defineTask } from '#kit'
import { remindGrants } from '../grant-reports'

export default defineTask(async (unit) => {
  await remindGrants(unit)
})
