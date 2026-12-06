// PD-50: an entry accepted on the programme board whose proposal said it needs no performing rights.
import { defineListener } from '#kit'
import { rightsNotNeeded } from '../from-proposal'

export default defineListener(async (event, unit) => {
  const p = event.payload
  if (p.rightsStatus === 'none-needed') await rightsNotNeeded(unit, { productionId: String(p.productionId), entryId: String(p.entryId) })
})
