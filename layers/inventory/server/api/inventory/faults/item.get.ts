// The item a report is about, by its tag or the code on its label (S8).
import { defineRoute } from '#kit'
import { reportedItem } from '../../../fault-reading'
import { codeInput, type ReportedItem } from '../../../../shared/faults'

export default defineRoute({ ability: 'inventory.fault.report', rateLimit: 'default', input: codeInput }, async (_event, { input }) => {
  return await reportedItem(input.code) satisfies ReportedItem
})
