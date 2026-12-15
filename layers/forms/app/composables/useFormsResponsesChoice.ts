// Responses ticked in the table for one move on several (FB-403). Rows are chosen by id and the choice
// is dropped when the rows change, so a move never reaches a row that is no longer on screen.
import type { FormsMove, FormsStage } from './useFormsResponse'

interface Chosen { id: string, stage: { key: string | null } | null }

export function useFormsResponsesChoice<R extends Chosen>(rows: () => R[] | undefined, stages: () => (FormsStage & { moves: FormsMove[] })[] | undefined) {
  const chosen = ref<Record<string, boolean>>({})
  // A refresh keeps the ticks of rows still on screen, so a move that failed can be tried again.
  watch(rows, (now) => { chosen.value = Object.fromEntries((now ?? []).filter(r => chosen.value[r.id]).map(r => [r.id, true])) })
  const canMoveMany = computed(() => (stages() ?? []).some(s => s.moves.length))
  const chosenRows = computed(() => (rows() ?? []).filter(r => chosen.value[r.id]))
  function choosing(id: string, on: boolean) {
    const { [id]: _, ...rest } = chosen.value
    chosen.value = on ? { ...rest, [id]: true } : rest
  }
  const allChosen = computed(() => chosenRows.value.length === 0 ? false : chosenRows.value.length === (rows() ?? []).length ? true : 'indeterminate' as const)
  function chooseAll(on: boolean) {
    chosen.value = on ? Object.fromEntries((rows() ?? []).map(r => [r.id, true])) : {}
  }
  const chooseNone = () => { chosen.value = {} }
  /** The moves of the stage every chosen row is in; null when they are in different stages. */
  const sharedMoves = computed(() => {
    const keys = new Set(chosenRows.value.map(r => r.stage?.key ?? null))
    return keys.size === 1 ? stages()?.find(s => s.key === [...keys][0])?.moves ?? [] : null
  })
  return { chosen, chosenRows, choosing, allChosen, chooseAll, chooseNone, sharedMoves, canMoveMany }
}
