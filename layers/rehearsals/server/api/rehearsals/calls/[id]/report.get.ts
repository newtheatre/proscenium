// R1 to R3 (P7): a call's report, for its managers, or once sent for anyone who reads the schedule.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { readReport } from '../../../../reports'

export default defineRoute({
  ability: 'rehearsals.schedule.read',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => readReport(actor, getRouterParam(event, 'id')!))
