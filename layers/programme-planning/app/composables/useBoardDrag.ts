// The board's drag and drop (PP-04, PP-12): a tray entry dropped on a space is placed or pencilled, a
// draft placement or a pencil dropped is moved, each through the board's own writes and version.
import type { BoardDay, PlaceTarget } from '../../shared/board'
import { dropStart, readDragKey, readDropKey, writeFor, type Dragged } from '../utils/boardDrop'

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

export function useBoardDrag(day: () => BoardDay | null, targetOf: (dragged: Dragged) => PlaceTarget | null, writes: Writes) {
  const { t } = useT()

  function onDragEnd(event: DragEnd): Promise<boolean> | undefined {
    const dragged = readDragKey(event.operation.source?.id)
    const spaceId = readDropKey(event.operation.target?.id)
    const blockTop = event.operation.shape?.current.boundingRectangle.top
    const columnTop = event.operation.target?.element?.getBoundingClientRect().top
    const d = day()
    if (event.canceled || !dragged || !spaceId || blockTop === undefined || columnTop === undefined || !d) return
    const target = targetOf(dragged)
    if (!target) return
    const w = writeFor(target)
    const startsAt = dropStart({ blockTop, columnTop, dayStart: d.start, dayEnd: d.end })
    return writes.send(w.path, w.method, { ...w.body, spaceId, startsAt }, t(w.done, { title: target.title }))
  }

  return { onDragEnd }
}
