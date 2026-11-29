// The show report practice's tasks (PD-30): the act times recorded to the last act down, then submitted.
import { all, definePracticeChecks } from '#kit'

export default definePracticeChecks({
  timings: async () => (await all("SELECT 1 FROM productions_report_timings WHERE kind = 'act-down' LIMIT 1")).length > 0,
  submit: async () => (await all("SELECT 1 FROM productions_show_reports WHERE state = 'submitted' LIMIT 1")).length > 0,
})
