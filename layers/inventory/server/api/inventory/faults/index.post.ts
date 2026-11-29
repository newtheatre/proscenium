// Reports a fault (F1, INV-36): from the form, an item's page or a show report's link. Photos follow,
// uploaded to the fault once it exists.
import { defineRoute } from '#kit'
import { reportFault } from '../../../faults'
import { reportInput, type ReportResult } from '../../../../shared/faults'

export default defineRoute({
  ability: 'inventory.fault.report',
  rateLimit: 'write',
  idempotent: true,
  input: reportInput,
}, async (_event, { input, unit, actor }) => {
  return await reportFault(unit.view(), actor, input) satisfies ReportResult
})
