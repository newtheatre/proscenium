// Rules W1 to W8, W10 and W11: what stands in a placement's way, from the space's occupancy and the
// entry's own facts. W13: the board and the publish review both read this one function.
import { shortHash } from '#modules/core'
import type { OccupancyItem } from '#modules/occupancy'
import type { BusyRow } from '#modules/person-busy'
import { HARD, NOTES } from '../shared/warnings'
import type { Warning, WarningKind } from '../shared/warnings'
import type { PlacedFacts, SpaceRule } from './warning-facts'

const PERFORMANCE = new Set(['performance-scheduled', 'performance-draft'])
const LENGTH_SLACK = 5 * 60_000 // not-policy: W10's five minutes, a rule of the spec

/** W7: the people's commitments by account, their names when the reader may see them, and the plan's pencils' entries. */
export interface BusyElsewhere {
  busy: ReadonlyMap<string, BusyRow[]>
  names: ReadonlyMap<string, string | null>
  pencils: ReadonlyMap<string, string>
}
export interface SpaceContext extends SpaceRule {
  exclusive: boolean
  turnaroundMs: number
  /** Every placement of the plan, by performance id. */
  placed: ReadonlyMap<string, PlacedFacts>
  /** Every pencil of the plan with a space of its own, by pencil id. */
  pencilled: ReadonlyMap<string, PlacedFacts>
  acknowledged: ReadonlyMap<string, { note: string | null }>
  elsewhere: BusyElsewhere
}
type Span = { from: number, to: number }
type Found = { kind: WarningKind, with: Warning['with'], elsewhere?: Warning['elsewhere'], facts: string }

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
  out.push(...twoPlaces(p.record.id, widened, facts, ctx))
  return out
}

/** W7: each of the entry's people busy elsewhere in the widened window, once for each other commitment. */
function twoPlaces(performanceId: string, widened: Span, facts: PlacedFacts, ctx: SpaceContext): Found[] {
  const person = (id: string) => ({ type: 'core.account', id, label: ctx.elsewhere.names.get(id) ?? null })
  return facts.people.flatMap(accountId => [
    ...otherPlacements(performanceId, widened, accountId, ctx).map(([otherId, other]) =>
      ({ kind: 'two-places' as const, with: person(accountId), elsewhere: { labelKey: 'programme-planning.person-busy.placement' }, facts: [accountId, otherId, other.from, other.to].join(',') })),
    ...busyRows(widened, accountId, facts.entryId, ctx).map(row =>
      ({ kind: 'two-places' as const, with: person(accountId), elsewhere: { labelKey: row.labelKey }, facts: [accountId, row.source, row.record?.id ?? '', row.from, row.to].join(',') })),
  ])
}

/** The plan's other placements this person is on, widened by their own get-in and get-out, that overlap. */
function otherPlacements(performanceId: string, widened: Span, accountId: string, ctx: SpaceContext): [string, PlacedFacts][] {
  return [...ctx.placed].filter(([id, other]) => id !== performanceId && other.people.includes(accountId)
    && overlaps(widened, { from: other.from - other.getInMs, to: other.to + other.getOutMs }))
}

/** What holds the person elsewhere, leaving out the plan's placements (counted above) and the entry's own pencils. */
function busyRows(widened: Span, accountId: string, entryId: string, ctx: SpaceContext): BusyRow[] {
  return (ctx.elsewhere.busy.get(accountId) ?? []).filter((row) => {
    const id = row.record?.id
    return !(id && (ctx.placed.has(id) || ctx.elsewhere.pencils.get(id) === entryId)) && overlaps(widened, row)
  })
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

const PENCIL = 'programme-planning.pencil'
const factsOf = (p: OccupancyItem, ctx: SpaceContext) => p.record.type === 'core.performance' ? ctx.placed.get(p.record.id) : p.record.type === PENCIL ? ctx.pencilled.get(p.record.id) : undefined

/** What else in the space stands in its way. A pencil is weighed against what is not a pencil: its own options may overlap. */
function againstOthers(p: OccupancyItem, items: readonly OccupancyItem[], ctx: SpaceContext): Found[] {
  return items.flatMap((other) => {
    if (other === p || (other.record.type === p.record.type && other.record.id === p.record.id) || (p.record.type === PENCIL && other.record.type === PENCIL)) return []
    const kind = kindAgainst(p, other, ctx)
    return kind ? [{ kind, with: { ...other.record, label: other.label }, facts: [other.record.id, other.from, other.to, ctx.changeoverMs, ctx.turnaroundMs].join(',') }] : []
  })
}

/**
 * Each placement's and pencil's warnings in one space, keyed by its performance or pencil id. A
 * pencil's are all notes: it never publishes and blocks nothing, so it is told and asked nothing.
 */
export function warningsIn(items: readonly OccupancyItem[], ctx: SpaceContext): Map<string, Warning[]> {
  const found = new Map<string, Warning[]>()
  for (const p of items) {
    const facts = factsOf(p, ctx)
    if (!facts) continue
    const pencil = p.record.type === PENCIL
    found.set(p.record.id, [...againstOthers(p, items, ctx), ...ownFacts(p, facts, ctx)].map(({ facts: about, ...w }) => {
      const key = warningKey(w.kind, p, about)
      const note = pencil || NOTES.has(w.kind)
      return { ...w, key, hard: !pencil && HARD[w.kind], note, acknowledged: !note && !HARD[w.kind] ? ctx.acknowledged.get(key) ?? null : null }
    }))
  }
  return found
}
