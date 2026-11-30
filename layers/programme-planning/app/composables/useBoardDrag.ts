// The board's drag and drop (PP-04, PP-12): a tray entry dropped on a space is placed or pencilled, a
// draft placement or a pencil dropped is moved, each through the board's own writes and version.
import type { BoardDay, PlaceTarget } from '../../shared/board'
import { dropStart, readDragKey, readDropKey, readSlotKey, writeFor, type Dragged } from '../utils/boardDrop'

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

  // P4: an accepted entry dropped on a slot's band gets one draft at each of the slot's times; a candidate, a pencil at each.
  function ontoSlot(dragged: Dragged, slotId: string): Promise<boolean> | undefined {
    const target = dragged.kind === 'entry' || dragged.kind === 'candidate' ? targetOf(dragged) : null
    if (!target) return
    const pencil = dragged.kind === 'candidate'
    return writes.send(`/slots/${slotId}/${pencil ? 'pencil' : 'place'}`, 'POST', { entryId: dragged.id }, t(pencil ? 'programme-planning.pencil.pencilled' : 'programme-planning.slot.placed', { title: target.title }))
  }

  // PP-04, PP-12: dropped on a space in the Day view, at the start its top edge was dropped at.
  function ontoSpace(event: DragEnd, dragged: Dragged, spaceId: string): Promise<boolean> | undefined {
    const blockTop = event.operation.shape?.current.boundingRectangle.top
    const columnTop = event.operation.target?.element?.getBoundingClientRect().top
    const d = day()
    const target = targetOf(dragged)
    if (blockTop === undefined || columnTop === undefined || !d || !target) return
    const w = writeFor(target)
    const startsAt = dropStart({ blockTop, columnTop, dayStart: d.start, dayEnd: d.end })
    return writes.send(w.path, w.method, { ...w.body, spaceId, startsAt }, t(w.done, { title: target.title }))
  }

  function onDragEnd(event: DragEnd): Promise<boolean> | undefined {
    const dragged = readDragKey(event.operation.source?.id)
    if (event.canceled || !dragged) return
    const slotId = readSlotKey(event.operation.target?.id)
    if (slotId) return ontoSlot(dragged, slotId)
    const spaceId = readDropKey(event.operation.target?.id)
    return spaceId ? ontoSpace(event, dragged, spaceId) : undefined
  }

  return { onDragEnd }
}
