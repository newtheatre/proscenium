// Moving a budget along from its page: propose, approve, send back, close, reopen and rename. Sending
// back and reopening ask for a note, so they open the note dialog rather than acting at once.
type BudgetState = 'draft' | 'proposed' | 'approved' | 'closed'
interface Standing { state: BudgetState, canManage: boolean, canApprove: boolean, ownProposal: boolean, hasAmounts: boolean }
interface PageAction { label: string, icon?: string, lesser?: boolean, disabled?: boolean, onSelect: () => unknown }

export function useBudgetWorkflow(budgetId: () => string, standing: () => Standing | null, done: { reload: () => Promise<unknown>, complain: (e: unknown) => void }) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const noting = ref<'send-back' | 'reopen' | null>(null)
  const renaming = ref(false)

  async function step(path: string, said: string) {
    try {
      await $api(`/api/budgets/budgets/${budgetId()}/${path}` as string, { method: 'POST', body: {} })
      toast.add({ title: t(said), color: 'success' })
      await done.reload()
    }
    catch (e) {
      done.complain(e)
    }
  }
  async function noted(kind: 'send-back' | 'reopen') {
    toast.add({ title: t(`budgets.screens.${kind}.done`), color: 'success' })
    await done.reload()
  }

  const pageActions = computed(() => {
    const s = standing()
    if (!s) return []
    const out: PageAction[] = []
    if (s.state === 'draft' && s.canManage) out.push({ label: t('budgets.screens.propose.action'), icon: 'i-lucide-send', disabled: !s.hasAmounts, onSelect: () => step('propose', 'budgets.screens.propose.done') })
    if (s.state === 'proposed' && s.canApprove) {
      if (!s.ownProposal) out.push({ label: t('budgets.screens.approve.action'), icon: 'i-lucide-check', onSelect: () => step('approve', 'budgets.screens.approve.done') })
      out.push({ label: t('budgets.screens.send-back.action'), icon: 'i-lucide-undo-2', lesser: true, onSelect: () => { noting.value = 'send-back' } })
    }
    if (s.state === 'approved' && s.canApprove) out.push({ label: t('budgets.screens.close.action'), icon: 'i-lucide-lock', lesser: true, onSelect: () => step('close', 'budgets.screens.close.done') })
    if (s.state === 'closed' && s.canApprove) out.push({ label: t('budgets.screens.reopen.action'), icon: 'i-lucide-lock-open', lesser: true, onSelect: () => { noting.value = 'reopen' } })
    if (s.state !== 'closed' && s.canManage) out.push({ label: t('budgets.screens.rename.action'), icon: 'i-lucide-pencil', lesser: true, onSelect: () => { renaming.value = true } })
    return out
  })
  return { pageActions, noting, renaming, noted }
}
