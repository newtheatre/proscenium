/** The most a seller may take off a line (BAR-17): the setting's share of it, rounded down to the minor unit. */
export function discountCap(lineMinor: number, maxPercent: number): number {
  return Math.floor(Math.max(0, lineMinor) * Math.min(Math.max(maxPercent, 0), 100) / 100) // not-policy: a percentage
}
