// PP-04 and PP-12 by pointer: what was dragged, onto which space, and the start its top edge was dropped at.
import type { PlaceTarget } from '../../shared/board'

export const HOUR_PX = 56 // not-policy: the Day view's drawing scale
const HOUR_MS = 3_600_000 // not-policy: an hour in milliseconds
const SNAP_MS = 15 * 60_000 // not-policy: drops snap to the quarter hour

/** An accepted entry is placed and a candidate pencilled; a placement or a pencil is moved. */
export const DRAGGED = ['entry', 'candidate', 'placement', 'pencil'] as const
export type Dragged = { kind: typeof DRAGGED[number], id: string }

export const dragKey = (d: Dragged) => `${d.kind}:${d.id}`
export const dropKey = (spaceId: string) => `space:${spaceId}`

export function readDragKey(raw: unknown): Dragged | null {
  if (typeof raw !== 'string') return null
  const [kind, id] = raw.split(':', 2)
  return (DRAGGED as readonly string[]).includes(kind ?? '') && id ? { kind: kind as Dragged['kind'], id } : null
}

/** P4: an offered slot's band in the Season view, which an accepted entry is dropped on. */
export const slotDropKey = (slotId: string) => `slot:${slotId}`
export function readSlotKey(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('slot:') ? raw.slice(5) || null : null
}

/** PP-18: a placement's block in the Day view, which an accepted entry is dropped on to join its line-up. */
export const blockDropKey = (performanceId: string) => `block:${performanceId}`
export function readBlockKey(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('block:') ? raw.slice(6) || null : null
}

export function readDropKey(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('space:') ? raw.slice(6) || null : null
}

/** The start for a block whose top edge is `blockTop` over a column whose top is `columnTop`, kept inside the day. */
export function dropStart(o: { blockTop: number, columnTop: number, dayStart: number, dayEnd: number }): number {
  const offset = Math.round((((o.blockTop - o.columnTop) / HOUR_PX) * HOUR_MS) / SNAP_MS) * SNAP_MS
  return Math.min(Math.max(o.dayStart + offset, o.dayStart), o.dayEnd - SNAP_MS)
}

/** What a write to the board for a target sends: its path under the plan, method, extra body and the toast's key. */
export function writeFor(target: PlaceTarget): { path: string, method: 'POST' | 'PATCH', body: Record<string, unknown>, done: string } {
  switch (target.kind) {
    case 'place': return { path: '/placements', method: 'POST', body: { entryId: target.entryId }, done: 'programme-planning.placement.placed' }
    case 'pencil': return { path: '/pencils', method: 'POST', body: { entryId: target.entryId }, done: 'programme-planning.pencil.pencilled' }
    case 'move': return { path: `/placements/${target.performanceId}`, method: 'PATCH', body: {}, done: 'programme-planning.placement.moved' }
    case 'move-pencil': return { path: `/pencils/${target.pencilId}`, method: 'PATCH', body: {}, done: 'programme-planning.pencil.moved' }
  }
}

const EVENING = '17' // not-policy: the hour an empty Day view opens at, when evening shows begin
/** PP-39: how far down the Day view opens: just above this plan's first block, else at the evening's first hour, else the top. */
export function openingScroll(tops: readonly number[], hours: readonly string[]): number {
  if (tops.length) return Math.max(0, Math.min(...tops) - HOUR_PX / 2)
  const evening = hours.findIndex(h => h.slice(11, 13) === EVENING) // not-policy: the hour in "YYYY-MM-DDTHH:mm"
  return Math.max(0, evening) * HOUR_PX
}
