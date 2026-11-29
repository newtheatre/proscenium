// Turn into… (S10): the targets this organiser may use for these groups, and the hand-over, which opens
// the owner's draft in a new tab. The tab opens before the request so a pop-up blocker lets it through.
export interface TargetOption { id: string, label: string }
export type TurnBody = { findId: string } | { date: string, start: number, end: number, title: string | null, groupIds: string[], accountIds: string[] }

export function useTurnInto(groupIds: () => string[]) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal, phrase } = useRefusal()
  const query = computed(() => ({ groupIds: groupIds() }))
  const { data } = useAPI<{ targets: TargetOption[], replacesMeeting: boolean }>('/api/availability/targets', { query, key: computed(() => `availability:targets:${groupIds().join(',')}`) })
  const targets = computed(() => data.value?.targets ?? [])
  // F9: a committee's meeting is made by its own module, so Arrange a meeting is not offered for it.
  const replacesMeeting = computed(() => data.value?.replacesMeeting ?? false)
  const turning = ref(false)

  async function turn(target: TargetOption, body: TurnBody): Promise<boolean> {
    const tab = window.open('', '_blank')
    turning.value = true
    try {
      const { link } = await $api<{ link: string }>(`/api/availability/targets/${target.id}/open`, { method: 'POST', body })
      if (tab) tab.location.href = link
      else await navigateTo(link)
      toast.add({ title: t('availability.target.opened', { what: target.label }), color: 'success' })
      return true
    }
    catch (e) {
      tab?.close()
      const refusal = toRefusal(e)
      toast.add({ title: phrase(refusal.reason) ?? t('availability.target.failed'), description: phrase(refusal.remedy), color: 'error' })
      return false
    }
    finally {
      turning.value = false
    }
  }
  return { targets, replacesMeeting, turning, turn }
}
