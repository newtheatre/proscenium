// A3, A4 (P7): a schedule manager marks the people called present, late, absent or excused.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { attendanceInput } from '../../../../../shared/attendance'
import { markAttendance } from '../../../../attendance'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: attendanceInput,
}, async (event, { input, unit }) => markAttendance(unit.view(), getRouterParam(event, 'id', { decode: true })!, input))
