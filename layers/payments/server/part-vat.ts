// Ruling R2: the VAT each settled part's sale posted, per code its owner named, kept on the part so that
// a refund reverses that split pro rata, the last refund taking what is left, whatever the rates are by then.
import { first, newId, nowMs, type UnitView } from '#kit'
import { splitVatGiven, type EntryInput } from '#modules/finance'
import { inclusive, ownerEntries } from './owner-entries'
import type { OwnerEntry } from './points/settlement'

export interface SoldVat { ownerCode: string, postedCode: string, grossMinor: number, taxMinor: number }

/** SQL for an UPDATE of payments_intent_parts: each part's sold VAT from a JSON object keyed by part id. */
export const SOLD_VAT = 'sold_vat = json_extract(?, \'$."\' || id || \'"\')'

/** A settled part's entries, split as ownerEntries splits them, with what each code posted for SOLD_VAT. */
export async function soldEntries(own: readonly OwnerEntry[], module: string): Promise<{ entries: EntryInput[], sold: SoldVat[] }> {
  const split = await ownerEntries(own, module)
  const byCode = new Map<string, SoldVat>()
  own.forEach((e, i) => {
    const ownerCode = e.taxCode ?? 'none'
    const now = byCode.get(ownerCode) ?? { ownerCode, postedCode: split[i]!.taxCode ?? 'none', grossMinor: 0, taxMinor: 0 }
    byCode.set(ownerCode, { ...now, grossMinor: now.grossMinor - e.amountMinor, taxMinor: now.taxMinor - (split[i]!.taxMinor ?? 0) })
  })
  return { entries: split, sold: [...byCode.values()] }
}

/**
 * A refund's entries: each code's VAT its share of the sale's to date less what earlier refunds took,
 * the last taking what is left. Null for a part sold before its split was kept, or a code it never sold.
 */
export async function refundEntries(unit: UnitView, ids: { partId: string, refundId: string }, own: readonly OwnerEntry[], module: string): Promise<EntryInput[] | null> {
  const part = await first<{ sold_vat: string | null }>('SELECT sold_vat FROM payments_intent_parts WHERE id = ?', ids.partId)
  if (!part?.sold_vat) return null
  const earlier = await first<{ shares: string }>('SELECT json_group_array(json(shares)) AS shares FROM payments_refund_vat WHERE part_id = ?', ids.partId)
  const sold = new Map((JSON.parse(part.sold_vat) as SoldVat[]).map(s => [s.ownerCode, { ...s, refundedGross: 0, refundedTax: 0 }]))
  for (const r of (JSON.parse(earlier?.shares ?? '[]') as SoldVat[][]).flat()) {
    const s = sold.get(r.ownerCode)
    if (s) sold.set(r.ownerCode, { ...s, refundedGross: s.refundedGross + r.grossMinor, refundedTax: s.refundedTax + r.taxMinor })
  }
  const asked = new Map<string, number>()
  for (const e of own) asked.set(e.taxCode ?? 'none', (asked.get(e.taxCode ?? 'none') ?? 0) + e.amountMinor)
  if ([...asked.keys()].some(code => !sold.has(code))) return null
  const shares: SoldVat[] = []
  const given = new Map<string, { code: string, taxMinor: number }>()
  for (const [ownerCode, grossMinor] of asked) {
    const s = sold.get(ownerCode)!
    const upTo = (gross: number) => (s.grossMinor <= 0 || gross >= s.grossMinor ? s.taxMinor : Math.round(s.taxMinor * gross / s.grossMinor))
    const taxMinor = upTo(s.refundedGross + grossMinor) - s.refundedTax
    given.set(ownerCode, { code: s.postedCode, taxMinor })
    shares.push({ ownerCode, postedCode: s.postedCode, grossMinor, taxMinor })
  }
  unit.add({ sql: 'INSERT INTO payments_refund_vat (id, refund_id, part_id, shares, created_at) VALUES (?, ?, ?, ?, ?)', params: [newId('prv'), ids.refundId, ids.partId, JSON.stringify(shares), nowMs()] })
  return splitVatGiven(inclusive(own, module), 'output', given)
}
