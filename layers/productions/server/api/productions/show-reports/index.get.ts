// S8: played performances whose report is still to submit, late first, across the productions the person may read.
import { defineRoute } from '#kit'
import { outstandingReports } from '../../../show-reports'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ rows: await outstandingReports(actor) }))
