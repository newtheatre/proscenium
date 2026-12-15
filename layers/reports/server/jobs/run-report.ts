// Works out one copy of a report on the bulk lane (R2), then sends it when a schedule asked for it (S8).
import { defineJob } from '#kit'
import { runReport } from '../runs'
import { afterScheduledRun } from '../schedules'

export default defineJob<{ runId: string }>(async ({ runId }) => {
  await runReport(runId)
  await afterScheduledRun(runId)
})
