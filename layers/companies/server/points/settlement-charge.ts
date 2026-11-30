// Contract for companies.settlement-charge (spec part 5, CO-44): what a company owes another module for
// an engagement, such as Inventory's kit hire, drawn onto the settlement as charge lines it owes (S2).

export interface ChargeEngagement { id: string, companyId: string, productionId: string | null, currency: string }

export interface ChargeLine {
  /** `<module>:<id>`: a charge is on one engagement's settlement at a time. */
  sourceRef: string
  label: string
  /** What the company owes, above zero, in the engagement's currency. */
  amountMinor: number
}

export interface SettlementCharge {
  /** The charges for one engagement as they stand when the settlement is worked out. */
  lines: (engagement: ChargeEngagement) => Promise<ChargeLine[]>
}
