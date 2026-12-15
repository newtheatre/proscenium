// What the console and the server share about a programme import (C-63): its states, mapping,
// preview summary and the view of one import.
export type ImportKind = 'spreadsheet' | 'pretalx'
export type ImportState = 'previewed' | 'applying' | 'applied' | 'undoing' | 'undone' | 'failed'

/** Source names to ids: a room to a space or 'skip', a category to a term, a track to a collection. */
export interface ImportMapping { rooms: Record<string, string>, categories: Record<string, string>, tracks: Record<string, string> }

export interface ImportSummary {
  total: number
  new: number
  updated: number
  unchanged: number
  skipped: number
  /** pretalx sessions with no date yet, left out (R1); missing from imports read before it was counted. */
  unscheduled?: number
  refused: { line: number, reason: string }[]
  clashes: { line: number, title: string, with: string }[]
  rooms: string[]
  categories: string[]
  tracks: string[]
}

export interface UndoBlocker { kind: 'production' | 'performance', id: string, title: string, startsAt: number | null, productionId: string }
export interface ImportOption { value: string, label: string }

export interface ImportView {
  id: string
  kind: ImportKind
  state: ImportState
  sourceUrl: string | null
  season: { id: string, name: string }
  collection: { id: string, name: string } | null
  done: number
  failure: string | null
  createdAt: number
  appliedAt: number | null
  undoneAt: number | null
  fileKept: boolean
  mapping: ImportMapping
  summary: ImportSummary
  /** What it made that is still there. */
  made: { productions: number, performances: number }
  /** What undo would be refused for, while it could be undone. */
  blockers: UndoBlocker[]
  options: { spaces: ImportOption[], categories: ImportOption[], collections: ImportOption[] }
}
