// Contract for companies.settlement-note (spec part 5, BC-41): lines another module shows on an
// engagement's settlement, such as Budgets' funding awards. Information only: never posted or netted.

export interface NoteEngagement { id: string, companyId: string, productionId: string | null }

export interface NoteLine { label: string, amountMinor: number, currency: string, link: string | null }

export interface SettlementNote {
  /** The lines for one engagement, in the order to show them. */
  lines: (engagement: NoteEngagement) => Promise<NoteLine[]>
}
