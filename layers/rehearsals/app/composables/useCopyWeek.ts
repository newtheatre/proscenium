// Copy week (P1; RH-16): the week shown made again a week later as drafts, after a confirm naming how
// many calls and rooms, then the planner moves on. A refusal, such as a room taken, copies nothing.
import { parseDate } from '@internationalized/date'
import type { SeenCall } from '../../server/schedule-view'
import type { CopySkipped } from '../../server/copy-week'
import type { CallWarning } from '../../shared/warnings'

const SKIPS = ['started', 'units', 'people'] as const

export function useCopyWeek(productionId: () => string, copied: () => Promise<unknown>) {
  const { t } = useT()
  const dates = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const busy = ref(false)

  function described(answer: { skipped: CopySkipped, warnings: CallWarning[] }) {
    const left = SKIPS.filter(k => answer.skipped[k]).map(k => t(`rehearsals.planner.skipped.${k}`, { count: answer.skipped[k] }))
    const parts = [left.length ? t('rehearsals.planner.copy-skipped', { list: left.join('; ') }) : '', answer.warnings.length ? t('rehearsals.planner.copied-warnings', { count: answer.warnings.length }) : '']
    return parts.filter(Boolean).join(' ') || undefined
  }

  /** Asks first: one press makes a week of drafts and a booking request for each room, seen by room managers at once. */
  async function copy(from: string, calls: SeenCall[]) {
    const kept = calls.filter(c => c.state !== 'cancelled')
    const rooms = kept.filter(c => c.bookableId).length
    const week = dates.dayLong(parseDate(from).add({ days: 7 }).toString())
    const asked = await confirm({
      verb: t('rehearsals.planner.copy-verb'),
      thing: t('rehearsals.planner.copy-confirm.thing', { count: kept.length, week }),
      consequence: rooms ? t('rehearsals.planner.copy-confirm.rooms', { count: rooms }) : t('rehearsals.planner.copy-confirm.drafts'),
      button: t('rehearsals.planner.copy-week'),
      tone: 'primary',
    })
    if (!asked) return
    busy.value = true
    try {
      const answer = await $api<{ copied: number, skipped: CopySkipped, warnings: CallWarning[] }>(`/api/rehearsals/productions/${encodeURIComponent(productionId())}/weeks/copy`, { method: 'POST', body: { from } })
      const warn = answer.warnings.length > 0 || SKIPS.some(k => answer.skipped[k])
      toast.add({ title: t('rehearsals.planner.copied', { count: answer.copied }), description: described(answer), color: warn ? 'warning' : 'success' })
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
