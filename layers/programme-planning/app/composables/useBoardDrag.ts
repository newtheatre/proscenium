// The board's drag and drop (PP-04): a tray entry dropped on a space is placed, a draft placement
// dropped is moved, each through the board's own writes so the version and the reload are the same.
import type { BoardDay } from '../../shared/board'
import { dropStart, readDragKey, readDropKey } from '../utils/boardDrop'

interface Rect { top: number }
export interface DragEnd {
  canceled: boolean
  operation: {
    source: { id: unknown } | null
    target: { id: unknown, element?: Element | null } | null
    shape?: { current: { boundingRectangle: Rect } } | null
  }
}
interface Writes { send: (path: string, method: 'POST' | 'PATCH', body: Record<string, unknown>, done: string) => Promise<boolean> }

export function useBoardDrag(day: () => BoardDay | null, titleOf: (kind: 'entry' | 'placement', id: string) => string | undefined, writes: Writes) {
  const { t } = useT()

  function onDragEnd(event: DragEnd): Promise<boolean> | undefined {
    const dragged = readDragKey(event.operation.source?.id)
    const spaceId = readDropKey(event.operation.target?.id)
    const blockTop = event.operation.shape?.current.boundingRectangle.top
    const columnTop = event.operation.target?.element?.getBoundingClientRect().top
    const d = day()
    if (event.canceled || !dragged || !spaceId || blockTop === undefined || columnTop === undefined || !d) return
    const startsAt = dropStart({ blockTop, columnTop, dayStart: d.start, dayEnd: d.end })
    const title = titleOf(dragged.kind, dragged.id) ?? ''
    return dragged.kind === 'entry'
      ? writes.send('/placements', 'POST', { entryId: dragged.id, spaceId, startsAt }, t('programme-planning.placement.placed', { title }))
      : writes.send(`/placements/${dragged.id}`, 'PATCH', { spaceId, startsAt }, t('programme-planning.placement.moved', { title }))
  }

  return { onDragEnd }
}
