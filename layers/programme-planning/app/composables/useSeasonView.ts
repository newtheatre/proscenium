// The board's Season view (screen 4): which view the board shows, the season's counts, the offered
// slots its bands draw, and the dialogue that puts an entry in a slot from the keyboard (P4).
import type { OfferedSlot } from '../../shared/slots'
import type { SeasonAnswer } from '../../shared/season'

export async function useSeasonView(planId: () => string | undefined, key: Ref<string>) {
  const { t } = useT()
  const route = useRoute()
  const router = useRouter()
  const view = computed(() => route.query.view === 'season' ? 'season' : 'day')
  const views = computed(() => [{ value: 'day', label: t('programme-planning.season.day-view') }, { value: 'season', label: t('programme-planning.season.season-view') }])
  const showView = (to: string) => router.push({ query: { ...route.query, view: to === 'season' ? 'season' : undefined } })
  // Both reads start before either is awaited: a composable called after an await has lost the Nuxt instance.
  const [seasonRead, slotsRead] = await Promise.all([
    useAPI<SeasonAnswer>(() => `/api/programme-planning/plans/${planId()}/season`, { key: `programme-planning:season-view:${key.value}`, immediate: !!planId() }),
    useAPI<{ slots: OfferedSlot[] }>(() => `/api/programme-planning/plans/${planId()}/slots`, { key: `programme-planning:slots:${key.value}`, immediate: !!planId() }),
  ])
  const { data: season, status: seasonStatus, error: seasonError, refresh: refreshSeason } = seasonRead
  const { data: offered, refresh: refreshSlots } = slotsRead
  const slots = computed(() => offered.value?.slots ?? [])
  const slotting = ref(false)
  const slotEntry = ref<{ id: string, title: string, pencil: boolean } | null>(null)
  // A candidate is pencilled in the slot; an accepted entry is placed in it.
  function toSlot(entry: { id: string, title: string, state: string }) {
    slotEntry.value = { id: entry.id, title: entry.title, pencil: entry.state === 'candidate' }
    slotting.value = true
  }
  return { view, views, showView, season, seasonStatus, seasonError, refreshSeason, slots, refreshSlots, slotting, slotEntry, toSlot }
}
