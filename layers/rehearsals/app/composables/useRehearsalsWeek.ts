// Rehearsals this week (C2): every production's calls for one week from Monday on the shared calendar,
// filtered to rooms not yet confirmed (the default on a Monday) or rooms lost; week and filter live in the address.
import { parseDate, today } from '@internationalized/date'
import type { WeekCall } from '../../shared/week'

export const REHEARSALS_WEEK_SHOWS = ['all', 'unconfirmed', 'lost'] as const
type Show = typeof REHEARSALS_WEEK_SHOWS[number]
const DATE = /^\d{4}-\d{2}-\d{2}$/ // not-policy: a date's shape
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined

export async function useRehearsalsWeek() {
  const { t } = useT()
  const dates = useDates()
  const route = useRoute()
  const router = useRouter()
  const shift = (d: string, days: number) => parseDate(d).add({ days }).toString()
  const mondayOf = (d: string) => shift(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7)) // not-policy: midday, clear of any zone's edge
  const asked = computed(() => DATE.test(one(route.query.week) ?? '') ? one(route.query.week)! : today(dates.zone.value).toString())
  const days = computed(() => Array.from({ length: 7 }, (_, i) => shift(mondayOf(asked.value), i)))
  const heading = computed(() => dates.range(days.value[0]!, days.value[6]!))
  // On a Monday the job people come for is the rooms not yet confirmed, so that is the filter unless the address names one.
  const usual = computed<Show>(() => new Date(`${today(dates.zone.value).toString()}T12:00:00Z`).getUTCDay() === 1 ? 'unconfirmed' : 'all') // not-policy: midday, clear of any zone's edge; Monday
  const show = computed<Show>(() => REHEARSALS_WEEK_SHOWS.find(s => s === one(route.query.show)) ?? usual.value)
  const go = (query: Record<string, string | undefined>) => router.replace({ query: { ...route.query, ...query } })
  const step = (weeks: 1 | -1) => go({ week: shift(days.value[0]!, weeks * 7) })

  const query = computed(() => ({ from: days.value[0] }))
  const fetched = await useAPI<{ calls: WeekCall[] }>('/api/rehearsals/week', { key: 'rehearsals:console-week', query, watch: [query] })
  const shown = computed(() => (fetched.data.value?.calls ?? []).filter(c => show.value === 'all' || (show.value === 'unconfirmed' ? c.roomState === 'requested' : c.roomState === 'lost')))
  const items = computed(() => shown.value.map(c => ({
    id: c.id,
    title: `${c.production}: ${callHeading(c.kind, c.title, ', ')}`,
    detail: [c.place, c.roomState === 'none' ? null : t(`rehearsals.planner.room.${c.roomState}`)].filter(Boolean).join(' · ') || undefined,
    day: dates.toLocal(c.startsAt).slice(0, 10), // not-policy: the date part of a local date and time
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    colour: (c.state === 'cancelled' ? 8 : c.roomState === 'lost' || c.roomState === 'requested' ? 5 : 1) as 1 | 5 | 8,
    state: { label: t(`rehearsals.planner.state.${c.state}`), edge: c.state === 'draft' ? 'dashed' as const : c.state === 'cancelled' ? 'dotted' as const : 'solid' as const, usual: c.state === 'published' },
    to: `/members/productions/${encodeURIComponent(c.slug)}?tab=rehearsals.rehearsals&week=${days.value[0]}&call=${encodeURIComponent(c.id)}`,
  })))
  return { ...fetched, days, heading, show, step, go, items }
}
