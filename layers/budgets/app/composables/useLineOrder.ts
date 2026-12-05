// A budget's live lines in the order shown, by kind: a drag or an up/down moves the row here first,
// then the whole order is saved, expenses before income.
interface Ordered { id: string, kind: 'expense' | 'income', archivedAt: number | null }
type Move = { id: string, from: number, to: number }

export function useLineOrder<L extends Ordered>(lines: () => L[] | undefined, save: (lineIds: string[]) => Promise<void>) {
  const ordered = ref<L[]>([]) as Ref<L[]>
  watch(lines, (all) => { ordered.value = (all ?? []).filter(l => !l.archivedAt) }, { immediate: true })
  const expenses = computed(() => ordered.value.filter(l => l.kind === 'expense'))
  const incomes = computed(() => ordered.value.filter(l => l.kind === 'income'))
  const archived = computed(() => (lines() ?? []).filter(l => l.archivedAt))
  const groupOf = (kind: L['kind']) => ordered.value.filter(l => l.kind === kind)

  function reorder(kind: L['kind'], { id, from, to }: Move) {
    const group = groupOf(kind)
    const [moved] = group.splice(from, 1)
    if (!moved || moved.id !== id) return
    group.splice(to, 0, moved)
    ordered.value = kind === 'expense' ? [...group, ...incomes.value] : [...expenses.value, ...group]
    save([...expenses.value, ...incomes.value].map(l => l.id))
  }
  /** Where a line stands in its kind, for disabling up and down at the ends. */
  function place(l: L): { first: boolean, last: boolean } {
    const group = groupOf(l.kind)
    const at = group.findIndex(x => x.id === l.id)
    return { first: at <= 0, last: at >= group.length - 1 }
  }
  function move(l: L, by: -1 | 1) {
    const group = groupOf(l.kind)
    const from = group.findIndex(x => x.id === l.id)
    if (from + by < 0 || from + by >= group.length) return
    reorder(l.kind, { id: l.id, from, to: from + by })
  }
  return { ordered, expenses, incomes, archived, reorder, move, place }
}
