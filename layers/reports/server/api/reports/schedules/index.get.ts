// The Schedules list (REP-14): every schedule for a manager, a person's own otherwise.
import { defineRoute } from '#kit'
import { listSchedules } from '../../../schedules'

export default defineRoute({ ability: 'reports.report.view', rateLimit: 'default' }, async (_event, { actor }) => await listSchedules(actor))
