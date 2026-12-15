// The arrow keys on a sortable row's drag handle (SortableList): Up and Down move the row one place,
// also while the row is lifted from the keyboard, where dnd-kit's own step is too small to pass a row.
import type { InjectionKey } from 'vue'

/** The move an arrow key asks for: -1 up, 1 down, 0 none. */
export function handleKeyMove(event: KeyboardEvent): -1 | 0 | 1 {
  return event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
}

/**
 * Runs a row's move and keeps the keyboard on its handle as the list redraws, and again once the
 * move is saved. Focus is put back only where the redraw lost it: someone who has gone on to
 * another row keeps their place.
 */
export async function moveKeepingFocus(key: string, move: () => unknown): Promise<void> {
  const refocus = () => {
    const at = document.activeElement
    if (at && at !== document.body) return
    document.querySelector<HTMLElement>(`[data-drag-handle="${CSS.escape(key)}"]`)?.focus()
  }
  const done = move()
  await nextTick()
  refocus()
  await done
  await nextTick()
  refocus()
}

/** What a SortableList tells its rows: how many there are, and how to ask for a move. */
export interface SortableMoves { count: () => number, move: (move: { id: string, from: number, to: number }) => unknown, join: (id: string) => () => void }
export const SORTABLE_MOVES: InjectionKey<SortableMoves> = Symbol('core:sortable-moves')
