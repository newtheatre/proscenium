// CO-13: an entry accepted on the programme board becomes an engagement (rule E2).
import { defineListener } from '#kit'
import { openFromEntry } from '../from-entry'

export default defineListener(async (event, unit) => {
  const p = event.payload
  await openFromEntry(unit, {
    entryId: String(p.entryId),
    seasonId: String(p.seasonId),
    productionId: String(p.productionId),
    applicantAccountId: p.applicantAccountId ? String(p.applicantAccountId) : null,
    companyId: p.companyId ? String(p.companyId) : null,
  })
})
