// The performance was reinstated after being cancelled: the shifts the cancellation cancelled come back
// as drafts for the manager to publish again (review ruling A, 1 December 2026).
import { defineListener } from '#kit'
import { performanceReinstated } from '../rota'

export default defineListener(async (event, unit) => {
  const p = event.payload as { performanceId: string, reinstated?: boolean }
  if (p.reinstated) performanceReinstated(unit, p.performanceId)
})
