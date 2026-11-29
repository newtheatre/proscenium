// One performance's show report on screen (S6, S18): what it says now, and each write, with a toast
// that says it worked or why not. The live screen (S20) keeps its own queue.
import type { ShowReportView } from '../../shared/show-reports'

export async function useShowReport(performanceId: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const base = computed(() => `/api/productions/performances/${encodeURIComponent(toValue(performanceId))}/show-report`)
  const { data, status, error, refresh } = await useAPI<ShowReportView>(base, { key: computed(() => `productions:show-report:${toValue(performanceId)}`) })
  const busy = ref(false)

  async function send(path: string, method: 'POST' | 'PATCH' | 'DELETE', body: object, message?: string): Promise<boolean> {
    busy.value = true
    try {
      await $api(`${base.value}${path}`, { method, body, ...(method === 'POST' ? { headers: { 'idempotency-key': crypto.randomUUID() } } : {}) })
      if (message) toast.add({ title: message, color: 'success' })
      await refresh()
      return true
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
      return false
    }
    finally {
      busy.value = false
    }
  }

  return {
    data, status, error, refresh, busy, send,
    submit: (houseCount: number | null) => send('/submit', 'POST', { houseCount }, t('productions.report.submitted-toast')),
    distribute: () => send('/distribute', 'POST', {}, t('productions.report.distributed-toast')),
  }
}
