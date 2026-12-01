// Companies merged two companies, or undid a merge (G5): funding awards follow.
import { defineListener } from '#kit'
import { companyMerged, type CompanyMerged } from '../company-merges'

export default defineListener((event, unit) => {
  companyMerged(unit, event.payload as unknown as CompanyMerged)
})
