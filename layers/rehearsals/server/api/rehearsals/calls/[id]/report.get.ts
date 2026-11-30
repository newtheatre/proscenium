// R1 to R3 (P7): a call's report, for its managers, or once sent for anyone who reads the schedule.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { readReport } from '../../../../reports'

export default defineRoute({
  ability: 'rehearsals.schedule.read',
  record: event => ['rehearsals.call', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { actor }) => readReport(actor, getRouterParam(event, 'id', { decode: true })!))
