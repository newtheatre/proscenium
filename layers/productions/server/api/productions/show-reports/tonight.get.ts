// S20's start: tonight's performances whose show report the person writes.
import { defineRoute } from '#kit'
import { tonightsReports } from '../../../show-reports'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ rows: await tonightsReports(actor) }))
