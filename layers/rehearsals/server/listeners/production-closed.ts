// L1: the production was cancelled or withdrawn.
import { defineListener } from '#kit'
import { closeProduction } from '../lifecycle'

export default defineListener(async (event, unit) => {
  await closeProduction(unit, event.payload.productionId as string)
})
