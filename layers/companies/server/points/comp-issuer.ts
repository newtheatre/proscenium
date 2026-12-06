// Contract for companies.comp-issuer (spec part 13): the selling module that turns a company's asks for
// complimentary tickets into requests, issued at once within its allowance or left for an approver.
import type { UnitView } from '#kit'
import type { CompAsk, CompOffer } from '../../shared/views'

export type { CompAsk, CompOffer }

export interface CompAskRequest {
  companyRef: string
  companyName: string
  performanceId: string
  quantity: number
  email: string
  name: string
  reasonTermId: string
  /** Tickets per production; the ask is issued at once only within it (CT5, CT6). */
  allowance: number
  needsApproval: boolean
}

export interface CompIssuer {
  /** CT8: the productions on sale with a performance not yet started, soonest first. */
  offers: (companyRef: string) => Promise<CompOffer[]>
  /** CT5 to CT7: adds the request to the unit and issues it when it is within the allowance. */
  request: (unit: UnitView, request: CompAskRequest) => Promise<{ requestId: string, issued: boolean }>
  /** CT9: withdraws a waiting ask, or cancels its tickets before the performance starts. */
  cancel: (unit: UnitView, request: { companyRef: string, requestId: string, by: string | null }) => Promise<void>
  list: (companyRef: string) => Promise<CompAsk[]>
}
