// Daily at 08:00: each owner's reminder of their production tasks due soon (PD-19), and the licence
// managers' of royalty returns and hired materials due back (PD-25).
import { defineTask } from '#kit'
import { remindTasks } from '../reminders'
import { remindMaterials, remindReturns } from '../returns'

export default defineTask(async (unit) => {
  await remindTasks(unit)
  await remindReturns(unit)
  await remindMaterials(unit)
})
