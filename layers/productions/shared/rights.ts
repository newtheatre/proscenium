// Rights and licences (part 2 and 3, PD-20 to PD-22): the words both sides share.
export const RIGHTS_LIMITS = {
  holderName: 120,
  holderNote: 1000,
  workTitle: 200,
  authors: 200,
  reference: 60,
  restrictions: 2000,
  billing: 500,
} as const

export const LICENCE_KINDS = ['performance', 'music', 'materials-only', 'other'] as const
export const LICENCE_STATES = ['to-apply', 'applied', 'granted', 'refused', 'withdrawn', 'not-needed', 'held-by-company'] as const
export const SECURED_STATES = ['granted', 'not-needed', 'held-by-company'] as const
export const NOT_NEEDED_REASONS = ['public-domain', 'original-work', 'devised', 'other'] as const
export const RECORDING = ['no', 'archive-only', 'allowed'] as const
export const FEE_BASES = ['none', 'flat', 'per-performance', 'royalty', 'royalty-with-minimum'] as const
export const ROYALTY_MEASURES = ['box-office.gross', 'box-office.net', 'box-office.net-of-vat'] as const
export const LICENCE_MOVES = ['apply', 'grant', 'refuse', 'withdraw', 'not-needed'] as const
export const FEE_KINDS = ['deposit', 'advance', 'flat', 'royalty', 'materials-hire', 'other'] as const
/** Bases whose amount depends on the performances, so a return is sent after the last one. */
export const RETURN_BASES = ['per-performance', 'royalty', 'royalty-with-minimum'] as const

export type LicenceState = typeof LICENCE_STATES[number]

/** True when the production has a licence and every one still standing is secured. */
export function isSecured(states: readonly string[]): boolean {
  const standing = states.filter(s => s !== 'withdrawn')
  return standing.length > 0 && standing.every(s => (SECURED_STATES as readonly string[]).includes(s))
}
export type LicenceMove = typeof LICENCE_MOVES[number]

export interface HolderRow {
  id: string
  name: string
  website: string | null
  licensingEmail: string | null
  note: string | null
  licences: number
  archived: boolean
}

export interface LicenceTerms {
  reference: string | null
  performancesLicensed: number | null
  licensedFrom: string | null
  licensedTo: string | null
  capacityLimit: number | null
  restrictions: string | null
  billingWording: string | null
  billingNote: string | null
  recording: typeof RECORDING[number]
  feeBasis: typeof FEE_BASES[number]
  flatMinor: number | null
  royaltyBp: number | null
  minimumMinor: number | null
  royaltyMeasure: typeof ROYALTY_MEASURES[number] | null
  currency: string
}

export type LicenceWarning
  = | { code: 'too-many-performances', scheduled: number, licensed: number }
    | { code: 'outside-dates', count: number }
    | { code: 'over-capacity', count: number, limit: number }

export interface FeeRow {
  id: string
  kind: typeof FEE_KINDS[number]
  amountMinor: number
  estimated: boolean
  dueOn: string
  settledOn: string | null
  withdrawn: boolean
}

export interface MaterialRow {
  id: string
  description: string
  quantity: number
  receivedOn: string | null
  dueBackOn: string | null
  returnedOn: string | null
  depositMinor: number | null
}

export interface ReturnLine { performanceId: string, startsAt: number, label: string | null, tickets: number | null, figure: number | null, royalty: number | null }
export interface ReturnPanel { lines: ReturnLine[], totalMinor: number | null, complete: boolean, sent: boolean }

export interface LicenceRow extends LicenceTerms {
  id: string
  productionId: string
  workTitle: string
  authors: string | null
  kind: typeof LICENCE_KINDS[number]
  rightsHolderId: string | null
  rightsHolderName: string | null
  state: LicenceState
  notNeededReason: typeof NOT_NEEDED_REASONS[number] | null
  appliedOn: string | null
  decidedOn: string | null
  returnDueOn: string | null
  returnSentOn: string | null
  warnings: LicenceWarning[]
  fees: FeeRow[]
  materials: MaterialRow[]
}

export interface RightsPage {
  productionKind: string
  secured: boolean
  licences: LicenceRow[]
  holders: { id: string, name: string }[]
  canManage: boolean
  today: string
}

export interface LicenceListRow {
  id: string
  productionId: string
  productionTitle: string
  workTitle: string
  rightsHolderName: string | null
  state: LicenceState
  returnDueOn: string | null
  returnSentOn: string | null
}
