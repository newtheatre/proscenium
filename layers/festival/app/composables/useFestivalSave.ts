// The writes of a festival's page (C2): each section saves on its own, says so in a toast, and keeps
// a refusal for the section to show.
export function useFestivalSave(id: MaybeRefOrGetter<string>, refresh: () => Promise<unknown> | unknown) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function send(path: string, method: 'PATCH' | 'PUT' | 'POST' | 'DELETE', body: object, done: string): Promise<boolean> {
    refusal.value = null
    try {
      await $api(`/api/festival/festivals/${toValue(id)}${path}`, { method, body })
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }

  return { refusal, send }
}
