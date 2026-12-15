// Festival control (L1, AT-1 to AT-4): a tile per shown column with what is on, inside against
// capacity, and what starts next. Shared so the page and the tests read the same rules.

export type TileState = 'ok' | 'warn' | 'full' | 'unknown'

export interface TileItem { id: string, title: string, startsAt: number, endsAt: number, doorsAt: number | null, dropIn: boolean }

export interface ControlTile {
  spaceId: string
  label: string
  colour: string | null
  now: TileItem[]
  next: TileItem | null
  /** Null when no door counts are being taken, or nothing is on (AT-3). */
  inside: number | null
  capacity: number | null
  state: TileState
}

export interface ControlView {
  festival: { id: string, name: string, slug: string } | null
  /** The operating day shown: today while the festival runs, else its next day. */
  day: string | null
  running: boolean
  counting: boolean
  readAt: number
  refreshMs: number
  warnAt: number
  tiles: ControlTile[]
}

const PERCENT = 100 // not-policy: a percentage's whole

/** AT-1: amber at the warning share of capacity, red at capacity, unknown without a count or a capacity. */
export function tileState(inside: number | null, capacity: number | null, warnAt: number): TileState {
  if (inside === null || !capacity) return 'unknown'
  if (inside >= capacity) return 'full'
  return inside * PERCENT >= warnAt * capacity ? 'warn' : 'ok'
}

/** AT-4: figures older than twice the refresh are shown with their age. */
export const isStale = (readAt: number, now: number, refreshMs: number) => now - readAt > 2 * refreshMs

/** TT-5: a timed performance is on from its doors (or start), a drop-in one from its opening. */
export const isOnAt = (i: TileItem, at: number) => (i.dropIn ? i.startsAt : (i.doorsAt ?? i.startsAt)) <= at && at < i.endsAt

/** What is on at an instant, and the first thing to start after it, from a space's day. */
export function nowAndNextOf(items: readonly TileItem[], at: number): { now: TileItem[], next: TileItem | null } {
  const now = items.filter(i => isOnAt(i, at))
  const next = items.filter(i => i.startsAt > at && !isOnAt(i, at)).sort((a, b) => a.startsAt - b.startsAt)[0] ?? null
  return { now, next }
}
