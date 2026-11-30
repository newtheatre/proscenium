// The board's warnings (spec part 3, W1 to W13): worked out from one function so the board, the
// tray and the publish review never disagree. A hard warning is one publishing will refuse.
export const WARNING_KINDS = ['space-taken', 'closed', 'turnaround', 'room-in-use', 'closed-note', 'bumps', 'changeover', 'window', 'need', 'need-note', 'length', 'two-places'] as const
export type WarningKind = typeof WARNING_KINDS[number]

export interface Warning {
  kind: WarningKind
  hard: boolean
  /** A note is said but asks for nothing: no amber, no acknowledging. */
  note: boolean
  /** W11: its kind, the sorted ids it is about and the placement's times; a change to any is a new warning. */
  key: string
  /** What it is about: the other item's record and, when the reader may see it, its label. */
  with: { type: string, id: string, label: string | null }
  /** W7: what holds the person elsewhere, as a translation key such as core.person-busy.performance. */
  elsewhere?: { labelKey: string }
  /** W11: a soft warning someone has weighed, with their note. */
  acknowledged: { note: string | null } | null
}

export const HARD: Record<WarningKind, boolean> = {
  'space-taken': true, 'closed': true, 'turnaround': true, 'room-in-use': true, 'closed-note': false, 'bumps': false,
  'changeover': false, 'window': false, 'need': false, 'need-note': false, 'length': false, 'two-places': false,
}
export const NOTES: ReadonlySet<WarningKind> = new Set(['closed-note', 'need-note', 'length'])

/** W11: a warning may be acknowledged when it is soft and not a note. */
export const canAcknowledge = (kind: WarningKind) => !HARD[kind] && !NOTES.has(kind)
/** A soft warning still asking for attention. */
export const asksAttention = (w: Warning) => !w.hard && !w.note && !w.acknowledged
