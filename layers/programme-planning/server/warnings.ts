// Rules W1, W2, W3 and W5: what stands in a placement's way, from the space's occupancy. W13: the
// board and the publish review both read this one function.
import type { OccupancyItem } from '#modules/occupancy'
import { HARD } from '../shared/warnings'
import type { Warning, WarningKind } from '../shared/warnings'

const PERFORMANCE = new Set(['performance-scheduled', 'performance-draft'])

const overlaps = (a: { from: number, to: number }, b: { from: number, to: number }, gap = 0) => a.from < b.to + gap && a.to + gap > b.from

function kindAgainst(p: OccupancyItem, other: OccupancyItem, exclusive: boolean, gapMs: number): WarningKind | null {
  if (PERFORMANCE.has(other.kind)) {
    if (!exclusive) return null
    if (overlaps(p, other)) return 'space-taken'
    return overlaps(p, other, gapMs) ? 'turnaround' : null
  }
  if (!overlaps(p, other)) return null
  if (other.kind === 'closure' || other.kind === 'public-holiday') return other.yields ? 'closed-note' : 'closed'
  return other.yields ? 'bumps' : 'room-in-use'
}

/** Each placement's warnings in one space, keyed by its performance id. */
export function warningsIn(items: readonly OccupancyItem[], placed: ReadonlySet<string>, exclusive: boolean, gapMs: number): Map<string, Warning[]> {
  const found = new Map<string, Warning[]>()
  for (const p of items) {
    if (p.record.type !== 'core.performance' || !placed.has(p.record.id)) continue
    const list: Warning[] = []
    for (const other of items) {
      if (other === p || (other.record.type === p.record.type && other.record.id === p.record.id)) continue
      const kind = kindAgainst(p, other, exclusive, gapMs)
      if (kind) list.push({ kind, hard: HARD[kind], with: { ...other.record, label: other.label } })
    }
    found.set(p.record.id, list)
  }
  return found
}
