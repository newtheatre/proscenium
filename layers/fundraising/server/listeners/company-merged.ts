// Companies merged two companies, or undid a merge (E3).
import { defineListener } from '#kit'
import { companyMerged, type CompanyMerged } from '../company-merges'

export default defineListener((event, unit) => {
  companyMerged(unit, event.payload as unknown as CompanyMerged)
})
