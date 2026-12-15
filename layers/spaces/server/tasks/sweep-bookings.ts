// Every 15 minutes, the sweep in changes.ts (A6, L7, spent series). One set per kind per run, in the
// task's unit; a long backlog is cleared over the next runs.
import { defineTask } from '#kit'
import { sweepBookings } from '../changes'

const PER_RUN = 200 // not-policy: one set within the kit's set-rows limit

export default defineTask(async (unit) => {
  await sweepBookings(unit, PER_RUN)
})
