// Archive or restore a body or a post from its page's menu: archiving offers Undo, as a toast.
export function useArchiving(path: () => string, name: () => string, refresh: () => Promise<void>) {
  const { t } = useT()
  const toast = useToast()
  const { offer } = useUndo()
  const { act, refusal } = useGovernanceAct()
  const set = (archived: boolean) => act(path(), { method: 'PATCH', body: { archived } })

  async function archive() {
    if (!await set(true)) return
    await refresh()
    offer(t('governance.archive.archived', { name: name() }), async () => {
      await set(false)
      await refresh()
    })
  }
  async function restore() {
    if (!await set(false)) return
    toast.add({ title: t('governance.archive.restored', { name: name() }), color: 'success' })
    await refresh()
  }
  const item = (archived: boolean) => archived
    ? { label: t('governance.archive.restore'), icon: 'i-lucide-archive-restore', onSelect: () => { void restore() } }
    : { label: t('governance.archive.archive'), icon: 'i-lucide-archive', onSelect: () => { void archive() } }
  return { item, refusal }
}
