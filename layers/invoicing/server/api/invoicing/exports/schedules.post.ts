// Schedules a profile's export to an office's address (IE-30).
import { defineRoute } from '#kit'
import { createSchedule, scheduleFields } from '../../../schedules'
import { requireLedgerView } from '../../../ledger-view'

export default defineRoute({
  ability: 'invoicing.export.manage',
  rateLimit: 'write',
  input: scheduleFields,
}, async (_event, { input, actor, unit }) => {
  await requireLedgerView(actor)
  return createSchedule(unit, actor, input)
})
