// The performance moved to another space (BO-53): ticket holders are told the new place, or refunded,
// as decided, and the performance takes the new space's usual seating layout. An edit that also changed
// the time is handled here alone, so the decision is used once and each holder is told once.
import { defineListener } from '#kit'
import { performanceChanged } from '../change'
import { say } from '../orders'
import { relayout } from '../layouts'

export default defineListener(async (event, unit) => {
  const { performanceId, rescheduled } = event.payload as { performanceId: string, rescheduled?: boolean }
  await relayout(unit, performanceId)
  await performanceChanged(unit, performanceId, { kind: 'move', what: say(rescheduled ? 'box-office.email.what.rescheduled-and-moved' : 'box-office.email.what.moved') })
})
