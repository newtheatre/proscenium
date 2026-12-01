// The board's side panel of warnings (screen 3): every placement's and pencil's warnings over the
// days read, grouped by kind in the spec's order, and how many still ask for a look.
import type { BoardAnswer, BoardItem } from '../../shared/board'
import type { Warning, WarningKind } from '../../shared/warnings'
import { WARNING_KINDS, asksAttention } from '../../shared/warnings'

export interface WarningRow { warning: Warning, item: BoardItem, title: string, space: string }
export interface WarningGroup { kind: WarningKind, rows: WarningRow[] }

export function useBoardWarnings(board: () => BoardAnswer | null | undefined) {
  const rows = computed<WarningRow[]>(() => {
    const b = board()
    if (!b) return []
    const names = new Map(b.spaces.map(s => [s.id, s.name]))
    return b.occupancy.flatMap(o => o.items.flatMap((item) => {
      const own = item.placement ?? item.pencil
      return own ? own.warnings.map(warning => ({ warning, item, title: own.title, space: names.get(o.spaceId) ?? '' })) : []
    })).sort((a, b) => a.item.from - b.item.from)
  })
  const groups = computed<WarningGroup[]>(() => WARNING_KINDS
    .map(kind => ({ kind, rows: rows.value.filter(r => r.warning.kind === kind) }))
    .filter(g => g.rows.length))
  const asking = computed(() => rows.value.filter(r => r.warning.hard || asksAttention(r.warning)).length)
  return { rows, groups, asking }
}
