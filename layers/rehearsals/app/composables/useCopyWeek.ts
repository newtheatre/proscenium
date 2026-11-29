// Copy week (P1; RH-16): the week shown made again a week later as drafts, then the planner moves on
// to that week. A refusal, such as a room taken next week, is shown as a toast and nothing is copied.
import type { CallWarning } from '../../shared/warnings'

export function useCopyWeek(productionId: () => string, copied: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const busy = ref(false)

  async function copy(from: string) {
    busy.value = true
    try {
      const answer = await $api<{ copied: number, warnings: CallWarning[] }>(`/api/rehearsals/productions/${encodeURIComponent(productionId())}/weeks/copy`, { method: 'POST', body: { from } })
      toast.add({
        title: t('rehearsals.planner.copied', { count: answer.copied }),
        description: answer.warnings.length ? t('rehearsals.planner.copied-warnings', { count: answer.warnings.length }) : undefined,
        color: answer.warnings.length ? 'warning' : 'success',
      })
      await copied()
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason || t('rehearsals.planner.copy-failed'), description: refusal.remedy, color: 'error' })
    }
    finally { busy.value = false }
  }
  return { busy, copy }
}
