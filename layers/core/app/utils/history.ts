// A record's history as the panel lists it: a run of changes by the system (each follow-on job
// after a person's change) folds into one line that opens, so the person's own change stands out.

export interface RecordHistoryEntry { at: number, who: string | null, kind: string, action: string, ability: string | null, detail: Record<string, unknown>, changes: { field: string }[] }

export type RecordHistoryLine
  = | { kind: 'entry', entry: RecordHistoryEntry, index: number }
    | { kind: 'system', key: string, entries: { entry: RecordHistoryEntry, index: number }[] }

/** Each run of two or more consecutive changes by the system becomes one line; the rest stay as they are. */
export function foldSystemRuns(entries: readonly RecordHistoryEntry[]): RecordHistoryLine[] {
  const lines: RecordHistoryLine[] = []
  let run: { entry: RecordHistoryEntry, index: number }[] = []
  const flush = () => {
    if (run.length > 1) lines.push({ kind: 'system', key: `system-${run[0]!.index}`, entries: run })
    else if (run.length === 1) lines.push({ kind: 'entry', ...run[0]! })
    run = []
  }
  entries.forEach((entry, index) => {
    if (entry.who) {
      flush()
      lines.push({ kind: 'entry', entry, index })
    }
    else run.push({ entry, index })
  })
  flush()
  return lines
}
