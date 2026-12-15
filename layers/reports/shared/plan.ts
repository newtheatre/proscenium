// Which reads a report needs (R1, M6): each figure by the rows (and the pivot), each row's total,
// each group's total and the grand total, because a distinct or level figure's total is never the
// sum of its parts. The page runs these in the browser and a copy on the server. A figure that does not
// break down by a key (an extra figure, K4) is read only as far as it does.
import type { FigureAnswers } from './table'
import type { ReportColumn } from './reports'

export interface Read { figure: string, slot: keyof FigureAnswers, by: string[] }

export function readsFor(columns: ReportColumn[], rowsBy: string | undefined, acrossBy: string | undefined): Read[] {
  return columns.flatMap(c => c.kind === 'figure' && c.readable ? figureReads(c.id, rowsBy && c.by.includes(rowsBy) ? rowsBy : undefined, acrossBy && c.by.includes(acrossBy) ? acrossBy : undefined, !!acrossBy) : [])
}

function figureReads(figure: string, down: string | undefined, across: string | undefined, pivoted: boolean): Read[] {
  const out: Read[] = [{ figure, slot: 'total', by: [] }]
  if (down && (across || !pivoted)) out.push({ figure, slot: 'rows', by: across ? [down, across] : [down] })
  if (down && pivoted) out.push({ figure, slot: 'rowTotals', by: [down] })
  if (across) out.push({ figure, slot: 'groupTotals', by: [across] })
  return out
}

/** The answers gathered into each figure's slots; a slot not read is null. */
export function gather<A>(reads: Read[], answers: A[]): Record<string, { rows: A | null, rowTotals: A | null, groupTotals: A | null, total: A }> {
  const out: Record<string, { rows: A | null, rowTotals: A | null, groupTotals: A | null, total: A }> = {}
  reads.forEach((r, i) => {
    const entry = out[r.figure] ??= { rows: null, rowTotals: null, groupTotals: null, total: undefined as unknown as A }
    entry[r.slot] = answers[i]!
  })
  return out
}
