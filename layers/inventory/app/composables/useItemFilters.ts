// The items list's filters and search (S1): department, category, location (and everything inside it),
// state and "inspection due", over the rows the server sent. A typed or scanned tag opens its item.
import type { ItemRow, ItemsList } from '../../shared/items'
import { ITEM_STATES } from '../../shared/states'

const ALL = 'all'

export function useItemFilters(list: Ref<ItemsList | null | undefined>) {
  const { t } = useT()
  const route = useRoute()
  const router = useRouter()
  // The filters live in the address, so a filtered list can be shared and survives going back.
  const write = (patch: Record<string, string | undefined>) => void router.replace({ query: { ...route.query, ...patch } })
  const read = (key: string) => typeof route.query[key] === 'string' ? route.query[key] as string : ALL
  const chosen = (key: string, also: Record<string, undefined> = {}) => computed({
    get: () => read(key),
    set: (v: string) => write({ ...also, [key]: v === ALL ? undefined : v }),
  })
  const filters = reactive({
    departmentId: chosen('department', { category: undefined }),
    categoryId: chosen('category'),
    locationId: chosen('location'),
    state: chosen('state'),
    due: computed({ get: () => route.query.due === '1', set: (v: boolean) => write({ due: v ? '1' : undefined }) }),
  })
  const q = ref('')

  const departmentItems = computed(() => [{ value: ALL, label: t('inventory.items.all-departments') }, ...(list.value?.departments ?? []).map(d => ({ value: d.id, label: d.name }))])
  const categoryItems = computed(() => [{ value: ALL, label: t('inventory.items.all-categories') }, ...(list.value?.categories ?? [])
    .filter(c => filters.departmentId === ALL || c.departmentId === filters.departmentId).map(c => ({ value: c.id, label: c.name }))])
  const locationItems = computed(() => [{ value: ALL, label: t('inventory.items.all-locations') }, ...locationTree(list.value?.locations ?? []).map(r => ({ value: r.location.id, label: r.path }))])
  const stateItems = computed(() => [{ value: ALL, label: t('inventory.items.all-states') }, ...ITEM_STATES.map(s => ({ value: s, label: t(`inventory.item-states.${s}`) }))])
  // A filter's name holds what it shows, so the words a person reads are the words a screen reader says.
  const named = (key: string, items: { value: string, label: string }[], value: string) => `${t(key)}: ${items.find(i => i.value === value)?.label ?? ''}`
  const labels = computed(() => ({
    department: named('inventory.items.filter-department', departmentItems.value, filters.departmentId),
    category: named('inventory.items.filter-category', categoryItems.value, filters.categoryId),
    location: named('inventory.items.filter-location', locationItems.value, filters.locationId),
    state: named('inventory.items.filter-state', stateItems.value, filters.state),
  }))

  const inside = computed(() => filters.locationId === ALL ? null : insideOf(list.value?.locations ?? [], filters.locationId))
  const words = computed(() => q.value.trim().toLowerCase())
  const isDue = (i: ItemRow) => !!i.nextDueOn && !!list.value && i.nextDueOn <= list.value.dueBy
  const matches = (i: ItemRow) => (filters.departmentId === ALL || i.departmentId === filters.departmentId)
    && (filters.categoryId === ALL || i.categoryId === filters.categoryId)
    && (!inside.value || inside.value.has(i.locationId))
    && (filters.state === ALL || i.state === filters.state)
    && (!filters.due || isDue(i))
    && (!words.value || i.tag.toLowerCase().includes(words.value) || i.name.toLowerCase().includes(words.value))

  const rows = computed(() => (list.value?.items ?? []).filter(matches))
  const current = computed(() => rows.value.filter(i => i.state !== 'disposed'))
  const disposed = computed(() => rows.value.filter(i => i.state === 'disposed'))
  const narrowed = computed(() => !!words.value || filters.due || [filters.departmentId, filters.categoryId, filters.locationId, filters.state].some(v => v !== ALL))
  // The whole tag, as on a label: opening it saves a click when scanning.
  const exact = computed(() => (list.value?.items ?? []).find(i => i.tag.toLowerCase() === words.value))

  return { filters, q, labels, departmentItems, categoryItems, locationItems, stateItems, current, disposed, narrowed, exact, isDue }
}
