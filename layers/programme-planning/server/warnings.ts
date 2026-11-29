// Rules W1 to W8, W10 and W11: what stands in a placement's way, from the space's occupancy and the
// entry's own facts. W13: the board and the publish review both read this one function.
import { shortHash } from '#modules/core'
import type { OccupancyItem } from '#modules/occupancy'
import { HARD, NOTES } from '../shared/warnings'
import type { Warning, WarningKind } from '../shared/warnings'
import type { PlacedFacts, SpaceRule } from './warning-facts'

const PERFORMANCE = new Set(['performance-scheduled', 'performance-draft'])
const LENGTH_SLACK = 5 * 60_000 // not-policy: W10's five minutes, a rule of the spec

export interface SpaceContext extends SpaceRule {
  exclusive: boolean
  turnaroundMs: number
  /** The plan's placements in this space's items, by performance id. */
  placed: ReadonlyMap<string, PlacedFacts>
  acknowledged: ReadonlyMap<string, { note: string | null }>
}
type Span = { from: number, to: number }
type Found = { kind: WarningKind, with: Warning['with'], facts: string }

const overlaps = (a: Span, b: Span, gap = 0) => a.from < b.to + gap && a.to + gap > b.from
const within = (a: Span, b: Span) => a.from >= b.from && a.to <= b.to

/** W4: the gap two shows need, the space's changeover or the earlier's get-out and the later's get-in. */
function neededGap(p: OccupancyItem, other: OccupancyItem, ctx: SpaceContext): number {
  const mine = ctx.placed.get(p.record.id)
  const theirs = ctx.placed.get(other.record.id)
  const [earlier, later] = p.from <= other.from ? [mine, theirs] : [theirs, mine]
  return Math.max(ctx.changeoverMs, (earlier?.getOutMs ?? 0) + (later?.getInMs ?? 0))
}

function kindAgainst(p: OccupancyItem, other: OccupancyItem, ctx: SpaceContext): WarningKind | null {
  if (PERFORMANCE.has(other.kind)) {
    if (!ctx.exclusive) return null
    if (overlaps(p, other)) return 'space-taken'
    if (overlaps(p, other, ctx.turnaroundMs)) return 'turnaround'
    return overlaps(p, other, neededGap(p, other, ctx)) ? 'changeover' : null
  }
  if (!overlaps(p, other)) return null
  if (other.kind === 'closure' || other.kind === 'public-holiday') return other.yields ? 'closed-note' : 'closed'
  return other.yields ? 'bumps' : 'room-in-use'
}

/** W6, W8 and W10: what the entry itself asks of this placement. */
function ownFacts(p: OccupancyItem, facts: PlacedFacts, ctx: SpaceContext): Found[] {
  const out: Found[] = []
  const widened = { from: p.from - facts.getInMs, to: p.to + facts.getOutMs }
  const cans = facts.windows.filter(w => w.kind === 'can')
  const outside = cans.length > 0 && !cans.some(w => within(widened, w))
  const barred = facts.windows.filter(w => w.kind === 'cannot' && overlaps(widened, w))
  const entry = { type: 'programme-planning.entry', id: facts.entryId, label: null }
  const windows = [facts.getInMs, facts.getOutMs, ...facts.windows.map(w => w.id)].join(',')
  if (outside || barred.length) out.push({ kind: 'window', with: entry, facts: windows })
  for (const need of facts.needs) {
    if (!ctx.features.has(need.termId)) out.push({ kind: need.level === 'required' ? 'need' : 'need-note', with: { type: 'core.term', id: need.termId, label: need.label }, facts: need.termId })
  }
  if (facts.minutesMs && Math.abs((p.to - p.from) - facts.minutesMs) > LENGTH_SLACK) out.push({ kind: 'length', with: entry, facts: String(facts.minutesMs) })
  return out
}

/** W11: a warning's key, its kind and the placement, then a hash of every fact it rests on, so an acknowledgement lapses when any changes. */
export function warningKey(kind: WarningKind, p: Span & { record: { id: string } }, facts: string): string {
  return `${kind}:${p.record.id}:${shortHash([kind, p.record.id, p.from, p.to, facts].join('|'))}`
}

/** W6: whether the placement, with its get-in and get-out, sits inside a window the entry would rather have. */
export function preferMet(p: Span, facts: PlacedFacts | undefined): boolean {
  if (!facts) return false
  const widened = { from: p.from - facts.getInMs, to: p.to + facts.getOutMs }
  return facts.windows.some(w => w.kind === 'prefer' && within(widened, w))
}

/** Each placement's warnings in one space, keyed by its performance id. */
export function warningsIn(items: readonly OccupancyItem[], ctx: SpaceContext): Map<string, Warning[]> {
  const found = new Map<string, Warning[]>()
  for (const p of items) {
    const facts = p.record.type === 'core.performance' ? ctx.placed.get(p.record.id) : undefined
    if (!facts) continue
    const list: Found[] = []
    for (const other of items) {
      if (other === p || (other.record.type === p.record.type && other.record.id === p.record.id)) continue
      const kind = kindAgainst(p, other, ctx)
      if (kind) list.push({ kind, with: { ...other.record, label: other.label }, facts: [other.record.id, other.from, other.to, ctx.changeoverMs, ctx.turnaroundMs].join(',') })
    }
    list.push(...ownFacts(p, facts, ctx))
    found.set(p.record.id, list.map(({ facts: about, ...w }) => {
      const key = warningKey(w.kind, p, about)
      const soft = !HARD[w.kind] && !NOTES.has(w.kind)
      return { ...w, key, hard: HARD[w.kind], note: NOTES.has(w.kind), acknowledged: soft ? ctx.acknowledged.get(key) ?? null : null }
    }))
  }
  return found
}
