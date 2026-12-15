// What a loans list row offers on its menu and right click (S4): approve or decline a request, or go to
// the desk to hand it out or take it back, each only where this person may do it for its department.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { LoanRow } from '../../shared/loans'

interface Allowed { lending: { id: string }[], issuing: { id: string }[] }

export function useLoanRowActions(allowed: Ref<Allowed | null | undefined>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const declining = ref<LoanRow | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const may = (key: keyof Allowed, l: LoanRow) => !!allowed.value?.[key].some(d => d.id === l.departmentId)

  async function write(l: LoanRow, path: string, body: object, done: string): Promise<boolean> {
    refusal.value = null
    try {
      await $api(`/api/inventory/loans/${encodeURIComponent(l.id)}${path}`, { method: 'POST', body })
      toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      await refresh()
    }
  }

  // Approval can be refused for a line in the way; the toast says so and the loan page names it.
  async function approve(l: LoanRow) {
    if (await write(l, '/approve', {}, t('inventory.loan.approved'))) return
    toast.add({ title: refusal.value?.reason, description: refusal.value?.remedy, color: 'error', actions: [{ label: t('inventory.loans.open'), to: `/console/inventory/loans/${encodeURIComponent(l.id)}`, color: 'neutral', variant: 'outline' }] })
  }

  async function decline(note: string): Promise<boolean> {
    const l = declining.value
    if (!l || !await write(l, '/decline', { note }, t('inventory.loan.declined'))) return false
    declining.value = null
    return true
  }

  function choose(l: LoanRow) {
    refusal.value = null
    declining.value = l
  }

  function rowActions(l: LoanRow): DropdownMenuItem[] {
    const desk = `/console/inventory/desk?loan=${encodeURIComponent(l.id)}`
    return [
      ...l.state === 'requested' && may('lending', l)
        ? [{ label: t('inventory.loan.approve'), icon: 'i-lucide-check', onSelect: () => { void approve(l) } }, { label: t('inventory.loan.decline'), icon: 'i-lucide-x', onSelect: () => choose(l) }]
        : [],
      ...['approved', 'out'].includes(l.state) && may('issuing', l)
        ? [{ label: t(l.state === 'out' ? 'inventory.loan.desk-back' : 'inventory.loan.desk-out'), icon: 'i-lucide-scan-barcode', to: desk }]
        : [],
    ]
  }

  return { rowActions, declining, refusal, decline }
}
