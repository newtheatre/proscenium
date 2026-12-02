// The planner (screen P1): one week of a production's calls on the shared calendar, drafts outlined,
// the week chosen in the address, the call open in the editor named there too (`call`, or `new` with a day);
// a manager's calls still to come can be dragged to another day.
import { parseDate, today } from '@internationalized/date'
import type { SeenCall, SeenSchedule } from '../../server/schedule-view'

interface BoardItem { id: string, title: string, detail?: string, day: string, startsAt: number, endsAt: number, colour: 1 | 5 | 8, state: { label: string, edge: 'solid' | 'dashed' | 'dotted', usual?: boolean }, to: string, movable: boolean }

const DATE = /^\d{4}-\d{2}-\d{2}$/ // not-policy: a date's shape
const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined

export async function usePlanner(productionId: () => string, kinds: () => { id: string, label: string }[], canManage: () => boolean) {
  const { t } = useT()
  const dates = useDates()
  const route = useRoute()
  const router = useRouter()
  const fetched = await useAPI<SeenSchedule>(() => `/api/rehearsals/productions/${encodeURIComponent(productionId())}/schedule`, { key: `rehearsals:schedule:${productionId()}` })

  // The week shown: the address's, else this week, else the rehearsal period's first.
  const shift = (d: string, days: number) => parseDate(d).add({ days }).toString()
  const mondayOf = (d: string) => shift(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7)) // not-policy: midday, clear of any zone's edge
  const startDay = computed(() => {
    const asked = one(route.query.week)
    if (asked && DATE.test(asked)) return asked
    const now = today(dates.zone.value).toString()
    const s = fetched.data.value?.schedule
    return s && now < s.firstDate ? s.firstDate : now
  })
  const days = computed(() => Array.from({ length: 7 }, (_, i) => shift(mondayOf(startDay.value), i)))
  const heading = computed(() => dates.range(days.value[0]!, days.value[6]!))
  const go = (query: Record<string, string | undefined>) => router.replace({ query: { ...route.query, ...query } })
  const step = (weeks: 1 | -1) => go({ week: shift(days.value[0]!, weeks * 7) })
  const thisWeek = () => go({ week: undefined })

  const dayOf = (at: number) => dates.toLocal(at).slice(0, 10) // not-policy: the date part of a local date and time
  const inWeek = computed(() => (fetched.data.value?.calls ?? []).filter(c => days.value.includes(dayOf(c.startsAt))))
  const drafts = computed(() => inWeek.value.filter(c => c.state === 'draft').length)
  const kindLabel = (id: string) => kinds().find(k => k.id === id)?.label ?? t('rehearsals.planner.call')
  const roomWord = (c: SeenCall) => c.roomState === 'none' ? null : t(`rehearsals.planner.room.${c.roomState}`)
  const callLink = (id: string) => router.resolve({ query: { ...route.query, call: id, new: undefined } }).fullPath

  const items = computed<BoardItem[]>(() => inWeek.value.map(c => ({
    id: c.id,
    title: c.title ? `${kindLabel(c.kindTermId)}: ${c.title}` : kindLabel(c.kindTermId),
    detail: [c.room ?? c.place, roomWord(c), c.units.map(u => u.label).join(', ')].filter(Boolean).join(' · ') || undefined,
    day: dayOf(c.startsAt),
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    colour: c.state === 'cancelled' ? 8 : c.roomState === 'lost' || c.roomUnconfirmed ? 5 : 1,
    state: { label: t(`rehearsals.planner.state.${c.state}`), edge: c.state === 'draft' ? 'dashed' : c.state === 'cancelled' ? 'dotted' : 'solid', usual: c.state === 'published' },
    to: callLink(c.id),
    movable: canManage() && (c.state === 'draft' || c.state === 'published') && c.startsAt > Date.now(),
  })))

  // The editor: a call named in the address, or a new one on a day.
  const open = computed(() => one(route.query.call) ? 'call' : one(route.query.new) ? 'new' : null)
  const editing = computed(() => (fetched.data.value?.calls ?? []).find(c => c.id === one(route.query.call)) ?? null)
  const newDay = computed(() => DATE.test(one(route.query.new) ?? '') ? one(route.query.new)! : days.value[0]!)
  const startNew = (day: string) => go({ new: day, call: undefined })
  const close = () => go({ call: undefined, new: undefined })
  const show = (callId: string) => go({ call: callId, new: undefined })

  return { ...fetched, days, heading, step, thisWeek, inWeek, items, drafts, open, editing, newDay, startNew, close, show }
}
