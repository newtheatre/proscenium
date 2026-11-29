// A schedule in words: "Mondays at 07:00, all of it", its state with why it paused, and the day
// choices its cadence offers.
import type { ScheduleListed } from '../../shared/schedules'

export function useScheduleWords() {
  const { t } = useT()
  const weekday = (day: number) => t(`reports.schedules.days.${day}`)
  const when = (s: Pick<ScheduleListed, 'cadence' | 'onDay' | 'sendAt'>) => t(`reports.schedules.cadence-sentence.${s.cadence}`, { day: s.onDay ? (s.cadence === 'weekly' ? weekday(s.onDay) : s.onDay) : '', time: s.sendAt })
  const cadence = (s: Pick<ScheduleListed, 'cadence' | 'onDay' | 'sendAt' | 'periodRule'>) => `${when(s)}, ${t(`reports.periods.${s.periodRule}`).toLowerCase()}`
  const badge = (s: Pick<ScheduleListed, 'state' | 'pausedReason'>) => s.state === 'active'
    ? { tone: 'success' as const, label: t('reports.schedules.states.active') }
    : s.state === 'ended'
      ? { tone: 'neutral' as const, label: t('reports.schedules.states.ended') }
      : { tone: 'warning' as const, label: t(`reports.schedules.paused.${s.pausedReason ?? 'by-person'}`) }
  const dayItems = (c: ScheduleListed['cadence']) => c === 'weekly'
    ? [1, 2, 3, 4, 5, 6, 7].map(d => ({ value: d, label: t(`reports.schedules.days.${d}`) })) // not-policy: the days of the week
    : c === 'monthly' ? Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: String(i + 1) })) : [] // not-policy: a day every month has
  return { cadence, badge, dayItems }
}
