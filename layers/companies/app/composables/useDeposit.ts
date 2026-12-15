import type { DepositView } from '../../shared/views'

/** CO-35: an engagement's deposit (M2, M3), and giving it back or keeping it. */
export async function useDeposit(engagementId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const fetched = await useAPI<DepositView>(() => `/api/companies/engagements/${engagementId()}/deposit`, { key: `companies:deposit:${engagementId()}` })

  async function close(action: 'return' | 'keep') {
    refusal.value = null
    try {
      const returnMinor = action === 'keep' ? 0 : fetched.data.value?.returnMinor ?? 0
      await $api(`/api/companies/engagements/${engagementId()}/deposit/close` as string, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { action, returnMinor } })
      await fetched.refresh()
      offer(t(action === 'keep' ? 'companies.deposit.kept-done' : 'companies.deposit.return-asked'))
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  return { ...fetched, refusal, close }
}
