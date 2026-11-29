// Daily: anonymises kept Gift Aid declarations once the Gift Aid retention has passed (E2).
import { defineTask } from '#kit'
import { sweepDeclarations } from '../gift-aid-erasure'

export default defineTask(async (unit) => {
  await sweepDeclarations(unit)
})
