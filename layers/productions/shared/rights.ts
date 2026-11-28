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

export type LicenceState = typeof LICENCE_STATES[number]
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
