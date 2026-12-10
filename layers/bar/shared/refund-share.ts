/**
 * A quantity refund's money (ruling R7): its units' share of what the line took, discount included; the last units take
 * what is left. Never more than is left on the line after goodwill already given back (week review ruling 3).
 */
export function quantityRefundMinor(line: { quantity: number, amountMinor: number, reversedQuantity: number, reversedMinor: number }, quantity: number): number {
  const upTo = (units: number) => Math.round(line.amountMinor * units / line.quantity)
  const share = upTo(line.reversedQuantity + quantity) - upTo(line.reversedQuantity)
  return Math.min(share, line.amountMinor - line.reversedMinor)
}
