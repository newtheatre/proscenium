// Daily at 08:00: on the digest's days, each lead's digest of overdue and coming tasks (PD-19).
import { defineTask } from '#kit'
import { sendDigest } from '../reminders'

export default defineTask(async (unit) => {
  await sendDigest(unit)
})
