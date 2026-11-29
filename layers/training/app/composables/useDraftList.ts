// An editor's ordered drafts, each kept by its key until the editor saves them all at once.
export function useDraftList<T extends { key: string }>() {
  const drafts = ref<T[]>([]) as Ref<T[]>
  function put(draft: T) {
    const i = drafts.value.findIndex(d => d.key === draft.key)
    if (i < 0) drafts.value.push(draft)
    else drafts.value.splice(i, 1, draft)
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= drafts.value.length) return
    const [item] = drafts.value.splice(from, 1)
    drafts.value.splice(to, 0, item!)
  }
  const remove = (key: string) => { drafts.value = drafts.value.filter(d => d.key !== key) }
  const { t } = useT()
  /** A row's menu: the editor's own entries, then moving up and down, then removing. */
  const menu = <E extends object>(i: number, own: E[]) => [
    [
      ...own,
      { label: t('training.step-editor.up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move(i, i - 1) },
      { label: t('training.step-editor.down'), icon: 'i-lucide-arrow-down', disabled: i === drafts.value.length - 1, onSelect: () => move(i, i + 1) },
    ],
    [{ label: t('training.step-editor.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove(drafts.value[i]!.key) }],
  ]
  return { drafts, put, move, remove, menu }
}
