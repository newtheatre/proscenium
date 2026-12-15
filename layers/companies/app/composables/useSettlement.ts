import type { SettlementPage, SettlementVersion } from '../../shared/views'

/** An engagement's settlement (CO-30 to CO-34): its versions and the steps on them. */
export async function useSettlement(engagementId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const fetched = await useAPI<SettlementPage>(() => `/api/companies/engagements/${engagementId()}/settlements`, { key: `companies:settlements:${engagementId()}` })
  const current = computed(() => fetched.data.value?.versions.find(v => !['superseded', 'void'].includes(v.state)) ?? null)

  async function act(path: string, body: Record<string, unknown>, done: string) {
    refusal.value = null
    try {
      await $api(path as string, { method: 'POST', body })
      await fetched.refresh()
      toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }
  const base = () => `/api/companies/engagements/${engagementId()}/settlements`

  return {
    ...fetched,
    current,
    refusal,
    propose: (v: SettlementVersion) => act(`${base()}/${v.id}/propose`, {}, t('companies.settlements.proposed')),
    approve: (v: SettlementVersion) => act(`/api/companies/settlements/${v.id}/approve`, { balanceMinor: v.balanceMinor }, t('companies.settlements.approved')),
    agree: (v: SettlementVersion) => act(`${base()}/${v.id}/answer`, { answer: 'agreed', balanceMinor: v.balanceMinor }, t('companies.settlements.you-agreed')),
    query: (v: SettlementVersion, note: string) => act(`${base()}/${v.id}/answer`, { answer: 'queried', note, balanceMinor: v.balanceMinor }, t('companies.settlements.you-queried')),
  }
}
