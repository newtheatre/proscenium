// A festival's public pages (P1 to P3): its home, read once per page, answering not found while it
// is not public (TT-1), and where a performance's production page is.
import type { FestivalHome } from '../../shared/timetable'

export async function usePublicFestival(slug: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const { data } = await useAPI<FestivalHome>(() => `/api/festival/public/${encodeURIComponent(toValue(slug))}`, { key: `festival:public:${toValue(slug)}` })
  if (!data.value) throw createError({ statusCode: 404, statusMessage: t('festival.public.not-found'), fatal: true })
  const home = computed(() => data.value!)
  const showPath = (productionSlug: string) => `/${home.value.over ? 'shows' : 'whats-on'}/${productionSlug}`
  return { home, showPath }
}
