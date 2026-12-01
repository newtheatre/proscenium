// The locations tree drawn as a list: each location after its parent, indented by depth, with its
// full path ("Costume store › Rail 3") for pickers.
import { LOCATION_DEPTH, type Location } from '../../shared/setup'

type Place = Pick<Location, 'id' | 'name' | 'parentId'>
export interface TreeRow<L extends Place = Location> { location: L, depth: number, path: string }

export function locationTree<L extends Place>(locations: L[]): TreeRow<L>[] {
  const children = new Map<string | null, L[]>()
  for (const l of locations) children.set(l.parentId, [...(children.get(l.parentId) ?? []), l])
  const out: TreeRow<L>[] = []
  const walk = (parentId: string | null, depth: number, above: string) => {
    for (const l of children.get(parentId) ?? []) {
      const path = above ? `${above} › ${l.name}` : l.name
      out.push({ location: l, depth, path })
      walk(l.id, depth + 1, path)
    }
  }
  walk(null, 1, '')
  return out
}

// A location and everything inside it, which it may not be moved into.
export function insideOf(locations: Place[], id: string): Set<string> {
  const found = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const l of locations) {
      if (l.parentId && found.has(l.parentId) && !found.has(l.id)) {
        found.add(l.id)
        grew = true
      }
    }
  }
  return found
}

export type Drop = { parentId: string | null } | { refused: 'inside' | 'too-deep' | 'unchanged' }

// INV-07: a location dragged onto another goes inside it, or onto the top level with null; the
// server checks the same rules (I5), this only says so before asking.
export function dropInto(locations: Place[], id: string, target: string | null): Drop {
  const moving = locations.find(l => l.id === id)
  if (!moving || moving.parentId === target) return { refused: 'unchanged' }
  const inside = insideOf(locations, id)
  if (target && inside.has(target)) return { refused: 'inside' }
  const rows = locationTree(locations)
  const depthOf = (lid: string) => rows.find(r => r.location.id === lid)?.depth ?? 1
  const levels = Math.max(...[...inside].map(depthOf)) - depthOf(id) + 1
  const landing = target ? depthOf(target) + 1 : 1
  return landing + levels - 1 > LOCATION_DEPTH ? { refused: 'too-deep' } : { parentId: target }
}
