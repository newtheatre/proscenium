// The console sidebar's rows, and pins (UI-49): a person's own rows drawn again at the top of it.
// Pure, so the server filters pins and the sidebar draws them by the same rules.
import { resolveEntry } from './navigation'

interface Entry { id: string, to: string, match?: string, unlisted?: boolean, area?: string, order?: number }
interface Area { id: string, order: number }
interface Group<E extends Entry, A extends Area> { everyday: E[], setup: E[], areas?: A[] }

/** One row of the sidebar: an entry, or an area's tabs folded into one row named for the area (UI-42). */
export interface SidebarRow<E extends Entry, A extends Area> {
  /** The entry's id, or the area's. A pin names a row by it. */
  id: string
  order: number
  area?: A
  /** The entries the row leads to, first one first; a plain entry is its own one tab. */
  tabs: E[]
}

/** A group's rows in the order the sidebar draws them: everyday first, each area at its order, then set-up. */
export function sidebarRows<E extends Entry, A extends Area>(group: Group<E, A>): SidebarRow<E, A>[] {
  // An unlisted entry (Merges) is not drawn: its page shows the listed entry it sits below as current.
  const listed = [...group.everyday, ...group.setup].filter(e => !e.unlisted)
  const areas = (group.areas ?? []).map(area => ({ id: area.id, order: area.order, area, tabs: listed.filter(e => e.area === area.id) })).filter(a => a.tabs.length)
  const folded = new Set(areas.flatMap(a => a.tabs.map(e => e.id)))
  const plain = (section: E[]): SidebarRow<E, A>[] => section.filter(e => !e.unlisted && !folded.has(e.id)).map((e, i) => ({ id: e.id, order: e.order ?? i, tabs: [e] }))
  const everyday = [...plain(group.everyday), ...areas]
  // Without areas the entries keep the order they came in; with them, the area takes its place by order.
  if (areas.length) everyday.sort((a, b) => a.order - b.order)
  return [...everyday, ...plain(group.setup)]
}

/** Every row of the sidebar by id, the first drawn where two share one. */
function rowsById<E extends Entry, A extends Area>(groups: readonly Group<E, A>[]): Map<string, SidebarRow<E, A>> {
  return new Map(groups.flatMap(g => sidebarRows(g)).reverse().map(r => [r.id, r]))
}

/** The rows the pins name, in the person's order: a pin to no row of this sidebar is left out, as is a repeat. */
export function pinnedRows<E extends Entry, A extends Area>(groups: readonly Group<E, A>[], pins: readonly string[]): SidebarRow<E, A>[] {
  const rows = rowsById(groups)
  return [...new Set(pins)].flatMap(id => rows.get(id) ?? [])
}

/** The pins drawn for this viewer: those naming a row of their sidebar now, in their order, at most `limit`. */
export function drawnPins<E extends Entry, A extends Area>(groups: readonly Group<E, A>[], pins: readonly string[], limit: number): string[] {
  return pinnedRows(groups, pins).slice(0, limit).map(r => r.id)
}

/** The ids a viewer may pin now: one for each row of their sidebar. */
export function pinnable<E extends Entry, A extends Area>(groups: readonly Group<E, A>[]): Set<string> {
  return new Set(rowsById(groups).keys())
}

/** The row the page at `path` sits under, which the sidebar marks current; undefined outside every row. */
export function rowAt<E extends Entry, A extends Area>(groups: readonly Group<E, A>[], path: string): SidebarRow<E, A> | undefined {
  const all = groups.flatMap(g => [...g.everyday, ...g.setup])
  const rows = groups.flatMap(g => sidebarRows(g))
  // A page below an unlisted entry of an area (a record) still sits under the area.
  const here = resolveEntry(all, path)
  const area = here?.area ? rows.find(r => r.area?.id === here.area) : undefined
  if (area) return area
  const current = resolveEntry(all.filter(e => !e.unlisted), path)?.id
  return rows.find(r => !r.area && r.id === current)
}

/** The pins with `id` added at the end, or undefined when the limit is reached. */
export function withPin(pins: readonly string[], id: string, limit: number): string[] | undefined {
  if (pins.includes(id)) return [...pins]
  return pins.length < limit ? [...pins, id] : undefined
}

export function withoutPin(pins: readonly string[], id: string): string[] {
  return pins.filter(p => p !== id)
}

/** The pins with `id` moved `by` places, stopping at either end. */
export function movedPin(pins: readonly string[], id: string, by: number): string[] {
  const from = pins.indexOf(id)
  const to = Math.min(Math.max(from + by, 0), pins.length - 1)
  if (from < 0 || to === from) return [...pins]
  const next = withoutPin(pins, id)
  next.splice(to, 0, id)
  return next
}
