// Approving, declining and withdrawing a request to spend (BC-16), from Approvals, Expenses or the
// request's own page. A refusal goes to `refused` when the screen has a place for it, else to a toast.
type Refusal = ReturnType<ReturnType<typeof useRefusal>['toRefusal']>
export interface DecidedRequest { id: string, description: string, currency: string, overMinor?: number }

export function useBudgetsRequestDecision(done: () => Promise<unknown>, refused?: (refusal: Refusal) => void) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const text = useBudgetText()

  const approveLabel = (r: DecidedRequest) => r.overMinor ? t('budgets.screens.approvals.approve-over', { amount: text.money(r.overMinor, r.currency) }) : t('budgets.screens.approvals.approve')
  async function post(r: DecidedRequest, step: string, body: object, said: string): Promise<boolean> {
    try {
      await $api(`/api/budgets/requests/${r.id}/${step}` as string, { method: 'POST', body })
    }
    catch (e) {
      const refusal = toRefusal(e)
      if (refused) refused(refusal)
      else toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
      return false
    }
    toast.add({ title: t(said), color: 'success' })
    await done()
    return true
  }
  const approve = (r: DecidedRequest) => post(r, 'approve', {}, 'budgets.screens.approvals.approved')
  /** Declines with the note the requester reads; a refusal is the caller's to show, inside its dialog. */
  async function decline(r: DecidedRequest, note: string): Promise<Refusal | null> {
    try {
      await $api(`/api/budgets/requests/${r.id}/decline` as string, { method: 'POST', body: { note: note.trim() } })
    }
    catch (e) {
      return toRefusal(e)
    }
    toast.add({ title: t('budgets.screens.approvals.declined'), color: 'success' })
    await done()
    return null
  }
  async function withdraw(r: DecidedRequest): Promise<boolean> {
    const sure = await confirm({ verb: t('budgets.screens.requests.withdraw'), thing: r.description, consequence: t('budgets.screens.requests.withdraw-consequence'), button: t('budgets.screens.requests.withdraw') })
    return sure ? post(r, 'withdraw', {}, 'budgets.screens.requests.withdrawn') : false
  }
  return { approveLabel, approve, decline, withdraw }
}
