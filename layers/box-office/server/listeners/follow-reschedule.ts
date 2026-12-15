// The performance moved in time (BO-53): ticket holders are told the new time, or refunded, as decided.
// An edit that also moved it is handled once, by follow-move, so one decision is carried out once.
import { defineListener } from '#kit'
import { performanceChanged } from '../change'
import { say } from '../orders'

export default defineListener(async (event, unit) => {
  const { performanceId, moved } = event.payload as { performanceId: string, moved?: boolean }
  if (moved) return
  await performanceChanged(unit, performanceId, { kind: 'reschedule', what: say('box-office.email.what.rescheduled') })
})
