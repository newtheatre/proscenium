// Daily at 08:00: each owner's reminder of their production tasks due soon (PD-19).
import { defineTask } from '#kit'
import { remindTasks } from '../reminders'

export default defineTask(async (unit) => {
  await remindTasks(unit)
})
