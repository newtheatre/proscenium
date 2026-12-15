// Claims each due schedule's slot once and queues its run (S2, S3).
import { defineTask } from '#kit'
import { runDueSchedules } from '../schedules'

export default defineTask(async () => {
  await runDueSchedules()
})
