// A cancelled production cancels its loans not yet out; loans already out stay out (L9).
import { defineListener } from '#kit'
import { productionCancelled } from '../redating'

export default defineListener(async (event, unit) => {
  await productionCancelled(unit, (event.payload as { productionId: string }).productionId)
})
