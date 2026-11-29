// Mondays at 09:00: each department's inspections digest (R2).
import { defineTask } from '#kit'
import { remindInspections } from '../inspection-reminders'

export default defineTask(async (unit) => {
  await remindInspections(unit)
})
