// A performance moved, was retimed or cancelled: the production's loans follow its last performance (L9).
import { defineListener } from '#kit'
import { followProduction } from '../redating'

export default defineListener(async (event, unit) => {
  await followProduction(unit, (event.payload as { productionId: string }).productionId)
})
