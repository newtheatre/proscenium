// Companies merged two companies, or undid a merge: the entries naming them follow (G5).
import { defineListener } from '#kit'
import { companyMerged } from '../company-merges'
import type { CompanyMerged } from '../company-merges'

export default defineListener((event, unit) => {
  companyMerged(unit, event.payload as unknown as CompanyMerged)
})
