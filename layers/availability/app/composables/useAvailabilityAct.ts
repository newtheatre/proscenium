// One action on a record (remind, cancel, decide): POST it, say it was done and refresh, or say why not.
export function useAvailabilityAct(base: () => string, refresh: () => Promise<unknown>) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal, phrase } = useRefusal()

  return async function act(path: string, body: object, done: string): Promise<boolean> {
    try {
      await $api(`${base()}/${path}`, { method: 'POST', body })
      toast.add({ title: done, color: 'success' })
      await refresh()
      return true
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: phrase(refusal.reason) ?? t('availability.mine.failed'), description: phrase(refusal.remedy), color: 'error' })
      return false
    }
  }
}
