// Makes a schedule (S1): to oneself with view, to others with reports.schedule.manage.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { createSchedule } from '../../../schedules'
import { scheduleFields } from '../../../schedule-input'

export default defineRoute({
  ability: 'reports.report.view',
  rateLimit: 'default',
  input: scheduleFields.extend({ report: z.string().max(80) }), // not-policy: a report id's length
}, async (_event, { actor, input, unit }) => await createSchedule(unit.view(), actor, input))
