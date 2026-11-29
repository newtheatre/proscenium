// R1, R3 (P7): write a call's report; once sent, only additions.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { reportInput } from '../../../../../shared/reports'
import { saveReport } from '../../../../reports'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: reportInput,
}, async (event, { input, unit, actor }) => saveReport(unit.view(), actor, getRouterParam(event, 'id')!, input))
