// The election a stand or nominate form is for (screens 3 and 4): its seat contests as choices, the
// one named in ?contest= or the only one chosen for the person, and the way back to the election.
import type { ElectionPage } from '../../shared/views'

export async function useSeatContests(state: { contestId: string | undefined }) {
  const { t } = useT()
  const route = useRoute()
  const id = computed(() => String(route.params.id))
  const back = computed(() => `/elections/${encodeURIComponent(id.value)}`)
  const page = await useAPI<ElectionPage>(() => `/api/elections/${encodeURIComponent(id.value)}/candidates`, { key: `elections:page:${id.value}` })
  const contests = computed(() => (page.data.value?.contests ?? []).filter(c => c.kind === 'seats').map(c => ({ value: c.id, label: c.title })))
  watchEffect(() => {
    if (state.contestId) return
    const named = contests.value.find(c => c.value === route.query.contest)
    if (named) state.contestId = named.value
    else if (contests.value.length === 1) state.contestId = contests.value[0]!.value
  })
  const trail = computed(() => [{ label: page.data.value?.election.title ?? t('elections.page.title'), to: back.value }])
  return { ...page, back, contests, trail }
}
