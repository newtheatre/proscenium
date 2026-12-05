/** A quantity refund's money (ruling R7): its units' share of what the line took, discount included; the last units take what is left. */
export function quantityRefundMinor(line: { quantity: number, amountMinor: number, reversedQuantity: number }, quantity: number): number {
  const upTo = (units: number) => Math.round(line.amountMinor * units / line.quantity)
  return upTo(line.reversedQuantity + quantity) - upTo(line.reversedQuantity)
}
