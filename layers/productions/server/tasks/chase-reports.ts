// Daily at 10:00: show reports outstanding past the due period are chased (PD-33).
import { defineTask } from '#kit'
import { chaseReports } from '../show-report-submit'

export default defineTask(async (unit) => {
  await chaseReports(unit)
})
