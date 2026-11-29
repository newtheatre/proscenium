// The board's warnings (spec part 3, W1 to W5, W13): worked out from one function so the board, the
// tray and the publish review never disagree. A hard warning is one publishing will refuse.
export const WARNING_KINDS = ['space-taken', 'closed', 'turnaround', 'room-in-use', 'closed-note', 'bumps'] as const
export type WarningKind = typeof WARNING_KINDS[number]

export interface Warning {
  kind: WarningKind
  hard: boolean
  /** What it is about: the other item's record and, when the reader may see it, its label. */
  with: { type: string, id: string, label: string | null }
}

export const HARD: Record<WarningKind, boolean> = { 'space-taken': true, 'closed': true, 'turnaround': true, 'room-in-use': true, 'closed-note': false, 'bumps': false }
