// Ruling R2: the VAT each settled part's sale posted, per code its owner named, kept so that a refund
// reverses that split pro rata, the last refund taking what is left, whatever the rates are by then.
import { all, newId, nowMs, type UnitView } from '#kit'
import { splitVatGiven, type EntryInput } from '#modules/finance'
import { inclusive, ownerEntries } from './owner-entries'
import type { OwnerEntry } from './points/settlement'

interface Kept { ownerCode: string, postedCode: string, grossMinor: number, taxMinor: number }

function keep(unit: UnitView, partId: string, refundId: string | null, rows: Kept[]): void {
  const at = nowMs()
  for (const r of rows) {
    unit.add({
      sql: 'INSERT INTO payments_part_vat (id, part_id, refund_id, owner_code, posted_code, gross_minor, tax_minor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      params: [newId('ppv'), partId, refundId, r.ownerCode, r.postedCode, r.grossMinor, r.taxMinor, at],
    })
  }
}

/** A settled part's entries, split as ownerEntries splits them, with what each code posted kept for its refunds. */
export async function soldEntries(unit: UnitView, partId: string, own: readonly OwnerEntry[], module: string): Promise<EntryInput[]> {
  const split = await ownerEntries(own, module)
  const byCode = new Map<string, Kept>()
  own.forEach((e, i) => {
    const ownerCode = e.taxCode ?? 'none'
    const now = byCode.get(ownerCode) ?? { ownerCode, postedCode: split[i]!.taxCode ?? 'none', grossMinor: 0, taxMinor: 0 }
    byCode.set(ownerCode, { ...now, grossMinor: now.grossMinor - e.amountMinor, taxMinor: now.taxMinor - (split[i]!.taxMinor ?? 0) })
  })
  keep(unit, partId, null, [...byCode.values()])
  return split
}

/**
 * A refund's entries: each code's VAT its share of the sale's to date less what earlier refunds took,
 * the last taking what is left. Null for a part sold before its split was kept, or a code it never sold.
 */
export async function refundEntries(unit: UnitView, ids: { partId: string, refundId: string }, own: readonly OwnerEntry[], module: string): Promise<EntryInput[] | null> {
  const rows = await all<{ owner_code: string, posted_code: string, refund_id: string | null, gross: number, tax: number }>(
    'SELECT owner_code, posted_code, refund_id, sum(gross_minor) AS gross, sum(tax_minor) AS tax FROM payments_part_vat WHERE part_id = ? GROUP BY owner_code, posted_code, refund_id IS NULL', ids.partId)
  const sold = new Map(rows.filter(r => r.refund_id === null).map(r => [r.owner_code, { postedCode: r.posted_code, gross: r.gross, tax: r.tax, refundedGross: 0, refundedTax: 0 }]))
  for (const r of rows.filter(r => r.refund_id !== null)) {
    const s = sold.get(r.owner_code)
    if (s) sold.set(r.owner_code, { ...s, refundedGross: s.refundedGross + r.gross, refundedTax: s.refundedTax + r.tax })
  }
  const asked = new Map<string, number>()
  for (const e of own) asked.set(e.taxCode ?? 'none', (asked.get(e.taxCode ?? 'none') ?? 0) + e.amountMinor)
  if (!sold.size || [...asked.keys()].some(code => !sold.has(code))) return null
  const kept: Kept[] = []
  const given = new Map<string, { code: string, taxMinor: number }>()
  for (const [ownerCode, grossMinor] of asked) {
    const s = sold.get(ownerCode)!
    const upTo = (gross: number) => (s.gross <= 0 || gross >= s.gross ? s.tax : Math.round(s.tax * gross / s.gross))
    const taxMinor = upTo(s.refundedGross + grossMinor) - s.refundedTax
    given.set(ownerCode, { code: s.postedCode, taxMinor })
    kept.push({ ownerCode, postedCode: s.postedCode, grossMinor, taxMinor })
  }
  keep(unit, ids.partId, ids.refundId, kept)
  return splitVatGiven(inclusive(own, module), 'output', given)
}
