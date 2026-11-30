// Hourly: each scheduled export whose slot has come, sent once its range may go (IE-30, E-12).
import { defineTask } from '#kit'
import { runDueSchedules } from '../schedules'

export default defineTask(async () => {
  await runDueSchedules()
})
