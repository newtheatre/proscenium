// One award as its console page reads it (GET /api/awards/awards/<id>).

export type AwardVisibility = 'public' | 'members' | 'hidden'
export interface AwardRecord {
  id: string
  typeId: string
  typeName: string
  accountId: string | null
  recipientName: string
  awardedOn: string
  awardedPrecision: 'day' | 'year'
  awardedFor: string | null
  citation: string | null
  productionId: string | null
  productionTitle: string | null
  decidedOn: string | null
  decisionNote: string | null
  source: string
  visibility: AwardVisibility
  state: 'current' | 'revoked'
  revokedAt: number | null
  revokeReason: string | null
  responseId: string | null
  listingPending: boolean
  typeDefaultVisibility: AwardVisibility
}
