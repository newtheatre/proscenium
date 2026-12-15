// PD-50 and rule 87: an entry accepted on the programme board, with what its proposal said about the rights.
import { defineListener } from '#kit'
import { licenceFromEntry, rightsNotNeeded } from '../from-proposal'

export default defineListener(async (event, unit) => {
  const p = event.payload
  const accepted = { productionId: String(p.productionId), entryId: String(p.entryId), rightsStatus: String(p.rightsStatus) }
  await licenceFromEntry(unit, accepted)
  if (p.rightsStatus === 'none-needed') await rightsNotNeeded(unit, accepted)
})
