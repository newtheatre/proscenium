// The day start or the time zone changed: open loans' due instants follow their due dates (L8).
import { defineListener } from '#kit'
import { followDayRule } from '../day-rule'

const DAY_SETTINGS = new Set(['core.locale.time-zone', 'core.locale.day-start'])

export default defineListener(async (event, unit) => {
  if (DAY_SETTINGS.has(event.payload.key as string)) await followDayRule(unit)
})
