// What GET /api/membership/schemes/:id says of one scheme, for its page in Admin and the parts of it.

export interface MembershipScheme {
  id: string
  key: string
  name: string
  summary: string | null
  side: 'members' | 'audience'
  state: 'draft' | 'open' | 'closed' | 'archived'
  joinMode: 'apply' | 'staff-only'
  lengthRule: 'fixed' | 'rolling' | 'indefinite'
  fixedEndMonth: number | null
  fixedEndDay: number | null
  rolloverDays: number
  renewalOpensDays: number
  graceDays: number
  voting: boolean
  holderMayEnd: boolean
  acceptsReference: boolean
  verifier: 'membership.staff' | 'membership.email-domain' | 'membership.list' | null
  verifierConfig: string | null
  requiresPayment: boolean
  needsApproval: boolean
}

export interface MembershipLengthOption { id: string, name: string, count: number, state: 'offered' | 'withdrawn' }

export interface MembershipSchemeDetail {
  scheme: MembershipScheme
  options: MembershipLengthOption[]
  checklist: { code: string, done: boolean }[]
  sideLocked: boolean
  endsByList: boolean
  example: { lengthOptionId: string | null, endsOn: string | null }[]
  lists: { id: string, name: string }[]
  feesOn: boolean
  feesModuleOn: boolean
  canImport: boolean
}
