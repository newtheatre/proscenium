// Contract for finance.vat-figures: a module whose documents have their own tax point (an invoice's
// time of supply, or its payment under cash accounting) gives its own figures, and its postings are left out of the ledger's.
export interface VatLine { code: string, netMinor: number, taxMinor: number }

export interface VatFigures {
  /** Sales and purchases by code for the days `from` to `to` inclusive, credit notes taking away; VAT with no code beside. Null leaves the module's postings to count by the ledger under that scheme. */
  figures: (range: { from: string, to: string, scheme: 'standard' | 'cash' }) => Promise<{ sales: VatLine[], purchases: VatLine[], otherOutputMinor?: number, otherInputMinor?: number } | null>
}
