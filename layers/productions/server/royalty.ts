// Part 3 "The royalty": each performance's share, rounded half up to the minor unit, then summed, so the
// return checks line by line against the holder's own statement.
import type { LicenceRow } from '../shared/rights'

type Basis = Pick<LicenceRow, 'feeBasis' | 'flatMinor' | 'royaltyBp' | 'minimumMinor'>

/** One performance's royalty from its figure; null when the figure is needed and not known. */
export function royaltyFor(basis: Basis, figure: number | null): number | null {
  if (basis.feeBasis === 'per-performance') return basis.flatMinor ?? 0
  if (basis.feeBasis !== 'royalty' && basis.feeBasis !== 'royalty-with-minimum') return 0
  if (figure === null) return null
  const share = Math.floor((Math.max(0, figure) * (basis.royaltyBp ?? 0) + 5_000) / 10_000) // not-policy: basis points, rounded half up
  return basis.feeBasis === 'royalty-with-minimum' ? Math.max(share, basis.minimumMinor ?? 0) : share
}

/** The total across performances, or null while any performance's royalty is unknown. */
export function royaltyTotal(basis: Basis, figures: (number | null)[]): number | null {
  const each = figures.map(f => royaltyFor(basis, f))
  return each.includes(null) ? null : (each as number[]).reduce((a, b) => a + b, 0)
}
