// Merge suggestions (ID-49): the pairs that may be one person, and "not the same person" with Undo.
// `accountId` narrows them to one person's page.
export type MergeSuggestionBand = 'strong' | 'likely' | 'possible'
export interface MergeSuggestionSide { id: string, name: string | null, since: number, claimed: boolean, disabled: boolean }
export interface MergeSuggestion { keep: MergeSuggestionSide, merge: MergeSuggestionSide, band: MergeSuggestionBand, reasons: string[] }

export async function useMergeSuggestions(accountId?: MaybeRefOrGetter<string | undefined>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { offer } = useUndo()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const key = computed(() => `core:merge-suggestions:${toValue(accountId) ?? 'all'}`)
  const result = await useAPI<{ suggestions: MergeSuggestion[], total: number }>('/api/core/accounts/merge-suggestions', {
    key: key.value,
    query: computed(() => (toValue(accountId) ? { accountId: toValue(accountId) } : {})),
  })

  const pairOf = (s: MergeSuggestion) => ({ accountIds: [s.keep.id, s.merge.id] })
  async function dismiss(s: MergeSuggestion) {
    try {
      await $api('/api/core/accounts/merge-suggestions/dismiss', { method: 'POST', body: pairOf(s) })
      offer(t('core.merge-suggestions.dismissed'), async () => {
        await $api('/api/core/accounts/merge-suggestions/restore', { method: 'POST', body: pairOf(s) })
        await result.refresh()
      })
      await result.refresh()
    }
    catch (e) {
      toast.add({ title: t('core.merge-suggestions.dismiss-failed'), description: toRefusal(e).reason, color: 'error' })
    }
  }

  const reviewLink = (s: MergeSuggestion) => ({ path: '/console/people/merge', query: { survivorId: s.keep.id, mergedAccountId: s.merge.id } })
  return { ...result, dismiss, reviewLink }
}
