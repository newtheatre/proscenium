// A3, A4 (P7): a schedule manager marks the people called present, late, absent or excused.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { attendanceInput } from '../../../../../shared/attendance'
import { markAttendance } from '../../../../attendance'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: attendanceInput,
}, async (event, { input, unit }) => markAttendance(unit.view(), getRouterParam(event, 'id')!, input))
