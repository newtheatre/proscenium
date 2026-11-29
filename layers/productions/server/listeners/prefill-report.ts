// Front of house recorded or corrected a timing (FH-53): the show report's act times follow (PD-29).
import { defineListener } from '#kit'
import { prefillTiming } from '../show-report-prefill'

export default defineListener(async (event, unit) => {
  const p = event.payload as { performanceId: string, timingId: string, kind: string, at: number }
  await prefillTiming(unit, p)
})
