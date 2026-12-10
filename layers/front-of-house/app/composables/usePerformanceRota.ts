// The Rota tab on a performance (UI-48): the night's shifts as its rota page reads them, what they add
// up to, and who is on each. People are added on the rota page itself, which the tab links to.
import { rotaFilling, type RotaShift } from '../utils/rota'

// Gave up their place or were taken off it: the rota page hides them until asked, and so does the tab.
const GONE = ['released', 'removed']

export async function usePerformanceRota(performanceId: () => string) {
  const { t } = useT()
  const { time } = useDates()
  const opens = useConsoleOpens()
  const { data, status, error, refresh } = await useAPI<{ shifts: RotaShift[] }>(() => `/api/front-of-house/performances/${encodeURIComponent(performanceId())}/rota`, { key: `front-of-house:rota:${performanceId()}` })

  const summary = computed(() => {
    const f = rotaFilling(data.value?.shifts ?? [])
    return t(f.wanted ? 'front-of-house.performance-rota.filled-wanted' : 'front-of-house.performance-rota.filled', f)
  })
  const describe = (s: RotaShift) => [
    t('front-of-house.performance-rota.call', { time: time(s.callAt) }),
    t('front-of-house.shift.places-value', { taken: s.placesTaken, places: s.places }),
    s.people.filter(p => !GONE.includes(p.state)).map(p => p.name).join(', '),
  ].filter(Boolean).join(' · ')
  const badge = (s: RotaShift): { tone: 'neutral' | 'warning' | 'success', label: string } => {
    if (s.state === 'draft' || s.state === 'cancelled') return { tone: 'neutral', label: t(`core.states.${s.state}`) }
    const wanted = Math.max(0, s.places - s.placesTaken)
    return wanted ? { tone: 'warning', label: t('front-of-house.performance-rota.wanted', { count: wanted }) } : { tone: 'success', label: t('front-of-house.performance-rota.full') }
  }
  // Offered only where it will open (the console's rota entry), as the kit asks of a link.
  const rotaTo = computed(() => {
    const to = `/console/front-of-house/rota/${encodeURIComponent(performanceId())}`
    return opens(to) ? to : undefined
  })
  return { data, status, error, refresh, summary, describe, badge, rotaTo }
}
