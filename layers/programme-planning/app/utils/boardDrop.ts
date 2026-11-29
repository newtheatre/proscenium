// PP-04 by pointer: what was dragged, onto which space, and the start its top edge was dropped at.
export const HOUR_PX = 56 // not-policy: the Day view's drawing scale
const HOUR_MS = 3_600_000 // not-policy: an hour in milliseconds
const SNAP_MS = 15 * 60_000 // not-policy: drops snap to the quarter hour

export type Dragged = { kind: 'entry' | 'placement', id: string }

export const dragKey = (d: Dragged) => `${d.kind}:${d.id}`
export const dropKey = (spaceId: string) => `space:${spaceId}`

export function readDragKey(raw: unknown): Dragged | null {
  if (typeof raw !== 'string') return null
  const [kind, id] = raw.split(':', 2)
  return (kind === 'entry' || kind === 'placement') && id ? { kind, id } : null
}

export function readDropKey(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('space:') ? raw.slice(6) || null : null
}

/** The start for a block whose top edge is `blockTop` over a column whose top is `columnTop`, kept inside the day. */
export function dropStart(o: { blockTop: number, columnTop: number, dayStart: number, dayEnd: number }): number {
  const offset = Math.round((((o.blockTop - o.columnTop) / HOUR_PX) * HOUR_MS) / SNAP_MS) * SNAP_MS
  return Math.min(Math.max(o.dayStart + offset, o.dayStart), o.dayEnd - SNAP_MS)
}
