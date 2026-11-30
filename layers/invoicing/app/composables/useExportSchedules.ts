// The scheduled exports under S8 (IE-30): the list, a schedule in words, and pausing, resuming or
// deleting one.
export interface ExportSchedule {
  id: string
  profileId: string
  profileName: string
  cadence: 'weekly' | 'monthly'
  onDay: number
  sendAt: string
  periodRule: 'last-week' | 'last-month'
  sendTo: string
  onlyClosed: boolean
  paused: boolean
  nextDueAt: number | null
}

export function useExportSchedules() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { dateTime } = useDates()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { data, refresh } = useAPI<{ schedules: ExportSchedule[], canManage: boolean }>('/api/invoicing/exports/schedules', { key: 'invoicing:export-schedules' })
  const day = (s: Pick<ExportSchedule, 'cadence' | 'onDay'>) => s.cadence === 'weekly' ? t(`invoicing.screens.schedules.days.${s.onDay}`) : String(s.onDay)
  const words = (s: ExportSchedule) => [
    t(`invoicing.screens.schedules.sentence.${s.cadence}`, { day: day(s), time: s.sendAt, period: t(`invoicing.screens.schedules.periods.${s.periodRule}`).toLowerCase(), to: s.sendTo }),
    s.nextDueAt ? t('invoicing.screens.schedules.next', { when: dateTime(s.nextDueAt) }) : null,
  ].filter(Boolean).join(' · ')
  async function act(s: ExportSchedule, action: 'pause' | 'resume' | 'delete') {
    try {
      await $api(`/api/invoicing/exports/schedules/${s.id}`, { method: 'POST', body: { action } })
      toast.add({ title: t(`invoicing.screens.schedules.done.${action}`), color: 'success' })
      await refresh()
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
    }
  }
  return { data, refresh, words, act }
}
