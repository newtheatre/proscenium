// An owner's entries as Payments posts them: on the owner's behalf, with any VAT inside a price split
// out onto Finance's VAT account (FIN-07). Sales and refunds are output VAT; money paid out is input.
import { splitVat, type EntryInput, type InclusiveEntry } from '#modules/finance'
import type { OwnerEntry } from './points/settlement'

/** The owner's entries as ledger entries on its behalf, VAT still inside. */
export const inclusive = (own: readonly OwnerEntry[], module: string): InclusiveEntry[] =>
  own.map(e => ({ account: e.account, amountMinor: e.amountMinor, forModule: module, productionId: e.productionId ?? null, performanceId: e.performanceId ?? null, taxCode: e.taxCode }))

export function ownerEntries(own: readonly OwnerEntry[], module: string, side: 'output' | 'input' = 'output'): Promise<EntryInput[]> {
  return splitVat(inclusive(own, module), side)
}
