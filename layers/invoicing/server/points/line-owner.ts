// Contract for invoicing.line-owner (I-19, I-36 to I-39): another module's record raised as a draft
// invoice, its lines locked and posted to the owner's accounts. One contribution per owner module.
import type { UnitView } from '#kit'
import type { EntryInput } from '#modules/finance'

export interface OwnedLine { key: string, description: string, quantityMilli: number, unitMinor: number, productionId?: string | null, taxCode?: string | null }
export interface OwnedInvoice { counterparty: { module: string, id: string }, direction: 'out' | 'in', reference?: string | null, lines: OwnedLine[] }
export interface OwnedPosting { sourceType: string, sourceId: string, key: string, netMinor: number, amountMinor: number, action: 'issue' | 'approve' | 'credit' }

export interface LineOwner {
  /** What to invoice for the record, or null when there is nothing to. */
  lines: (sourceType: string, sourceId: string) => Promise<OwnedInvoice | null>
  /** Entries on the owner's own accounts totalling `amountMinor`: minus the net on issue, plus it on a bill's approval, reversed on credit; never commits. */
  entries: (unit: UnitView, posting: OwnedPosting) => Promise<EntryInput[]>
}
