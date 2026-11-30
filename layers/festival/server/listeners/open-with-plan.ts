// FS-2: a festival opening "when the programme is published" is announced when its season's plan is.
import { defineListener } from '#kit'
import { openWithPlan } from '../states'

export default defineListener(async (event, unit) => {
  await openWithPlan(unit, String(event.payload.seasonId))
})
