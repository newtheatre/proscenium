// R2 (P7): send a call's report to the people rehearsals.reports.send-to names.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sendReport } from '../../../../../reports'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  input: z.object({}),
  rateLimit: 'write',
  idempotent: true,
}, async (event, { unit }) => sendReport(unit.view(), getRouterParam(event, 'id')!))
