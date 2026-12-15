// Daily at 09:00: loans due back soon or overdue, and hired-in kit due back to its owner (R1, R3, R4).
import { defineTask } from '#kit'
import { remindLoans } from '../reminders'

export default defineTask(async (unit) => {
  await remindLoans(unit)
})
