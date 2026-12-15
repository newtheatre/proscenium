// Borrow kit (S12): the catalogue, asked again when the dates change, searched and grouped by department.
import type { CatalogueDepartment, CatalogueItem } from '../../shared/borrowing'
import { toGroups } from '../utils/catalogue'

export function useCatalogue(dates: Ref<{ start: string, end: string }>) {
  const q = ref('')
  const query = computed(() => dates.value.start && dates.value.end ? { startsOn: dates.value.start, dueBackOn: dates.value.end } : {})
  const fetched = useAPI<{ items: CatalogueItem[], departments: CatalogueDepartment[] }>('/api/inventory/catalogue', { key: 'inventory:catalogue', query })
  const words = computed(() => q.value.trim().toLowerCase())
  const groups = computed(() => {
    const shown = (fetched.data.value?.items ?? []).filter(i => !words.value || `${i.name} ${i.tag} ${i.category}`.toLowerCase().includes(words.value))
    return toGroups(shown, fetched.data.value?.departments ?? [])
  })
  return { ...fetched, q, groups }
}
