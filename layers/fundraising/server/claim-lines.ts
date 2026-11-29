// What a claim holds (C2 to C4, FR-28): eligible gifts oldest first, small ones sharing a schedule row
// within one accounting period, until the schedule has 1,000 rows; and, for each claimed gift refunded
// since, one negative adjustment. Pure, so the rules can be tested without a database.

export interface Eligible { id: string, receivedOn: string, amountMinor: number, declarationId: string, period: string }
export interface Refunded { id: string, nowMinor: number, claimedMinor: number, claimedTaxMinor: number, ratePercent: number, declarationId: string }
export interface ClaimLine { donationId: string, kind: 'claim' | 'adjustment', amountMinor: number, taxMinor: number, aggregate: number | null, declarationId: string }

export const SMALL_GIFT_MINOR = 2000 // not-policy: HMRC's £20 limit for an aggregated gift
export const AGGREGATE_MAX_MINOR = 100000 // not-policy: HMRC's £1,000 limit for one aggregated row
export const SCHEDULE_ROWS = 1000 // not-policy: HMRC's limit for one schedule (C3)

/** C4: Gift Aid on an amount, rounded down to the penny. */
export const taxOn = (amountMinor: number, ratePercent: number) => Math.floor(amountMinor * ratePercent / 100) // not-policy: a percentage

/** The claim lines for eligible gifts and the number of schedule rows they make. Gifts that do not fit wait. */
export function gather(gifts: readonly Eligible[], ratePercent: number, aggregate: boolean): { lines: ClaimLine[], rows: number } {
  const lines: ClaimLine[] = []
  const open = new Map<string, { row: number, totalMinor: number }>()
  let rows = 0
  for (const gift of gifts) {
    const small = aggregate && gift.amountMinor <= SMALL_GIFT_MINOR
    const group = small ? open.get(gift.period) : undefined
    let row: number | null = null
    if (group && group.totalMinor + gift.amountMinor <= AGGREGATE_MAX_MINOR) {
      group.totalMinor += gift.amountMinor
      row = group.row
    }
    else {
      if (rows === SCHEDULE_ROWS) continue
      rows += 1
      if (small) {
        open.set(gift.period, { row: rows, totalMinor: gift.amountMinor })
        row = rows
      }
    }
    lines.push({ donationId: gift.id, kind: 'claim', amountMinor: gift.amountMinor, taxMinor: taxOn(gift.amountMinor, ratePercent), aggregate: row, declarationId: gift.declarationId })
  }
  return { lines, rows }
}

/** FR-28: a refund after a claim takes off what it reduced, at the rate it was claimed at. */
export const adjustments = (refunded: readonly Refunded[]): ClaimLine[] => refunded.map(r => ({
  donationId: r.id,
  kind: 'adjustment',
  amountMinor: r.nowMinor - r.claimedMinor,
  taxMinor: taxOn(r.nowMinor, r.ratePercent) - r.claimedTaxMinor,
  aggregate: null,
  declarationId: r.declarationId,
}))

/** Splits an amount across weights, each part rounded down and the rest to the largest, so the parts sum to it. */
export function apportion(amountMinor: number, weights: readonly { key: string, weight: number }[]): { key: string, amountMinor: number }[] {
  const total = weights.reduce((s, w) => s + w.weight, 0)
  if (!total) return []
  const sign = Math.sign(amountMinor)
  const parts = weights.map(w => ({ key: w.key, amountMinor: sign * Math.floor(Math.abs(amountMinor) * w.weight / total) }))
  const largest = parts.reduce((best, p, i) => weights[i]!.weight > weights[best]!.weight ? i : best, 0)
  parts[largest]!.amountMinor += amountMinor - parts.reduce((s, p) => s + p.amountMinor, 0)
  return parts.filter(p => p.amountMinor !== 0)
}
