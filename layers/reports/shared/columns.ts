// Moving a report's column in the builder, and what switching its kind clears. Formulas name columns
// by place (C1, C2), so a move renumbers every formula that names a column it shifts.
export interface MovableColumn { measure?: string, formula?: string, label?: string }

/** The columns and their row keys in the new order, or null when the move goes nowhere. */
export function moveColumn<C extends MovableColumn>(columns: C[], keys: string[], from: number, to: number): { columns: C[], keys: string[] } | null {
  if (to < 0 || to >= columns.length || from === to) return null
  const order = columns.map((_, i) => i)
  const [moved] = order.splice(from, 1)
  order.splice(to, 0, moved!)
  const place = new Map(order.map((old, now) => [old, now]))
  const renumber = (text: string) => text.replace(/[Cc](\d+)/g, (whole, n: string) => place.has(Number(n) - 1) ? `C${place.get(Number(n) - 1)! + 1}` : whole)
  return {
    columns: order.map(i => ({ ...columns[i]!, ...(columns[i]!.formula ? { formula: renumber(columns[i]!.formula!) } : {}) })),
    keys: order.map(i => keys[i]!),
  }
}

export type KindSwitchPart = 'columns' | 'layout' | 'filter' | 'chart' | 'sharing'
export interface SwitchableReport { columns: unknown[], rowsBy: string | null, acrossBy: string | null, filter: unknown, chart: string | null, shareRole: string | null }

/** What switching a report's kind clears, in the builder's order; nothing to ask about until it has columns. */
export function kindSwitchClears(report: SwitchableReport): KindSwitchPart[] {
  if (!report.columns.length) return []
  const set: [KindSwitchPart, boolean][] = [
    ['layout', !!(report.rowsBy || report.acrossBy)],
    ['filter', !!report.filter],
    ['chart', !!report.chart],
    ['sharing', !!report.shareRole],
  ]
  return ['columns', ...set.filter(([, on]) => on).map(([part]) => part)]
}
