// A production was cancelled: its open campaigns close, and whoever made each is told (part 5).
import { defineListener } from '#kit'
import { closeForCancelledProduction } from '../campaigns'

export default defineListener(async (event, unit) => {
  await closeForCancelledProduction(unit, (event.payload as { productionId: string }).productionId)
})
