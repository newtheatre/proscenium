// The performance moved in time (BO-53): ticket holders are told the new time, or refunded, as decided.
import { defineListener } from '#kit'
import { performanceChanged } from '../change'
import { say } from '../orders'

export default defineListener(async (event, unit) => {
  await performanceChanged(unit, (event.payload as { performanceId: string }).performanceId, { kind: 'reschedule', what: say('box-office.email.what.rescheduled') })
})
