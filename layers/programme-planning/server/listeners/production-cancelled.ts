// E8: core cancelled an accepted entry's production, so the entry is withdrawn; its placements stay.
import { defineListener } from '#kit'
import { productionCancelled } from '../decisions'

export default defineListener(async (event, unit) => {
  await productionCancelled(unit, String(event.payload.productionId))
})
