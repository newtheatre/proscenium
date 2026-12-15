// TT-10: the site's shape and its current festival, read once per page.
import type { CurrentFestival } from '../../shared/site'

export async function useCurrentFestival() {
  const { data } = await useAPI<CurrentFestival>('/api/festival/public/site/current', { key: 'festival:site:current' })
  return computed(() => data.value ?? { shape: 'theatre' as const, festival: null })
}
