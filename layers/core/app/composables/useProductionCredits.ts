// A production's credits (C-09), or one performance's (C-61), with what changes them: removing one
// and saving a section's order. Core's Credits tab and a module's own list of the same credits
// (Productions' People tab, UI-47) share it, so both write credits the same way.
export type CreditVisibility = 'public' | 'members' | 'hidden'
export interface ProductionCredit {
  id: string
  accountId: string | null
  accountLabel: string | null
  creditedName: string
  role: string
  sectionTermId: string
  visibility: CreditVisibility
  sort: number
  lineUpId?: string | null
}
export interface CreditSection { id: string, label: string, retired: boolean }

export async function useProductionCredits(productionId: string, performanceId?: string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const base = `/api/core/productions/${productionId}/credits`
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  // The production page has read the production by this key; a list drawn elsewhere says nothing.
  const { data: production } = useNuxtData<{ production?: { creditsPublic?: boolean } }>(`core:production:${productionId}`)
  // Every composable is called before the one await, which leaves the component's context behind.
  const { data, status, error, refresh } = await useAPI<{ credits: ProductionCredit[], sections: CreditSection[] }>(base, {
    key: `core:production:${productionId}:credits${performanceId ? `:${performanceId}` : ''}`,
    query: performanceId ? { performanceId } : undefined,
  })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const creditsHidden = computed(() => production.value?.production?.creditsPublic === false)

  /** The sections in the vocabulary's order, each with its credits; a retired section shows while it has some. */
  const grouped = computed(() => (data.value?.sections ?? [])
    .map(s => ({ ...s, credits: (data.value?.credits ?? []).filter(c => c.sectionTermId === s.id) }))
    .filter(s => !s.retired || s.credits.length))

  async function remove(credit: ProductionCredit): Promise<boolean> {
    if (!await confirm({ verb: t('core.production-credits.remove'), thing: `${credit.creditedName}, ${credit.role}`, consequence: t('core.production-credits.remove.consequence'), button: t('core.production-credits.remove.button') })) return false
    refusal.value = null
    try {
      await $api<{ id: string }>(`${base}/${credit.id}` as string, { method: 'DELETE', body: {} })
      await refresh()
      toast.add({ title: t('core.production-credits.removed'), color: 'success' })
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  // The list reorders at once and saves follow one at a time, unreloaded: a reload landing after a
  // quicker second move would put the list back a step.
  const moved = ref('')
  let saving: Promise<unknown> = Promise.resolve()
  /** Saves a section's whole order, `ids` being every credit in it; `credit` is the one that moved, to `place` of `count` shown. */
  async function order(sectionId: string, ids: string[], moving: { credit: ProductionCredit, place: number, count: number }) {
    if (data.value) {
      const byId = new Map(data.value.credits.map(c => [c.id, c]))
      const rest = data.value.credits.filter(c => c.sectionTermId !== sectionId)
      data.value = { ...data.value, credits: [...rest, ...ids.flatMap(i => byId.get(i) ?? [])] }
    }
    refusal.value = null
    const save = saving.then(() => $api<{ id: string }>(`${base}/order` as string, { method: 'PUT', body: { sectionTermId: sectionId, ids, performanceId: performanceId ?? null } }))
    saving = save.catch(() => undefined)
    try {
      await save
      moved.value = t('core.production-credits.moved', { name: moving.credit.creditedName, place: moving.place, count: moving.count })
    }
    catch (e) {
      refusal.value = toRefusal(e)
      await refresh()
    }
  }

  return { data, status, error, refresh, refusal, creditsHidden, grouped, remove, order, moved }
}
