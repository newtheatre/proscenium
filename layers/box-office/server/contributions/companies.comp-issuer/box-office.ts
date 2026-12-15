// Companies part 13: a company's asks for complimentary tickets become requests like any other, shown
// on the Complimentary tickets page and counted against the per-performance limit.
import type { UnitView } from '#kit'
import { asksOfCompany, cancelForCompany, offersForCompany, requestForCompany, type CompanyAsk } from '../../company-comps'

export default {
  offers: (companyRef: string) => offersForCompany(companyRef),
  request: (unit: UnitView, request: CompanyAsk) => requestForCompany(unit, request),
  cancel: (unit: UnitView, request: { companyRef: string, requestId: string, by: string | null }) => cancelForCompany(unit, request),
  list: (companyRef: string) => asksOfCompany(companyRef),
}
