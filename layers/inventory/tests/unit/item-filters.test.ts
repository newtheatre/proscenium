// The items list's filters (S1), kept in the address, with Nuxt's router stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { insideOf, locationTree } from '../../app/utils/location-tree'
import { useItemFilters } from '../../app/composables/useItemFilters'
import type { ItemRow, ItemsList } from '../../shared/items'

afterEach(() => vi.unstubAllGlobals())

const row = (id: string, more: Partial<ItemRow>) => ({ id, tag: id.toUpperCase(), name: id, state: 'active', departmentId: 'lx', categoryId: 'lanterns', locationId: 'store', nextDueOn: null, ...more }) as ItemRow
const list = {
  items: [row('lx-1', {}), row('lx-2', { nextDueOn: '2027-01-10' }), row('snd-1', { departmentId: 'snd', categoryId: 'speakers', locationId: 'rail' }), row('lx-3', { state: 'disposed' })],
  departments: [{ id: 'lx', name: 'Lighting' }, { id: 'snd', name: 'Sound' }],
  categories: [{ id: 'lanterns', name: 'Lanterns', departmentId: 'lx' }, { id: 'speakers', name: 'Speakers', departmentId: 'snd' }],
  locations: [{ id: 'store', name: 'Store', parentId: null }, { id: 'rail', name: 'Rail', parentId: 'store' }],
  editable: [], exportable: false, dueBy: '2027-01-31',
} as unknown as ItemsList

function setUp(query: Record<string, string> = {}) {
  stubApp(null)
  const route = reactive({ query: { ...query } as Record<string, string | undefined> })
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: ({ query }: { query: Record<string, string | undefined> }) => { route.query = query } }))
  vi.stubGlobal('locationTree', locationTree)
  vi.stubGlobal('insideOf', insideOf)
  return { route, f: useItemFilters(ref(list)) }
}

describe('useItemFilters', () => {
  it('reads the filters from the address and narrows the list', () => {
    const { f } = setUp({ department: 'lx', due: '1' })
    expect(f.filters.departmentId).toBe('lx')
    expect(f.filters.due).toBe(true)
    expect(f.current.value.map(i => i.id)).toEqual(['lx-2'])
    expect(f.narrowed.value).toBe(true)
  })

  it('writes a choice to the address, clears the category with a new department and drops "all"', () => {
    const { route, f } = setUp({ category: 'lanterns' })
    f.filters.departmentId = 'snd'
    expect(route.query).toEqual({ department: 'snd', category: undefined })
    f.filters.state = 'active'
    f.filters.due = true
    f.filters.due = false
    f.filters.state = 'all'
    expect(route.query).toEqual({ department: 'snd', category: undefined, state: undefined, due: undefined })
    expect(f.categoryItems.value.map(c => c.value)).toEqual(['all', 'speakers'])
  })

  it('takes a location with everything inside it, keeps disposed items apart and opens an exact tag', () => {
    const { f } = setUp({ location: 'store' })
    expect(f.current.value.map(i => i.id)).toEqual(['lx-1', 'lx-2', 'snd-1'])
    expect(f.disposed.value.map(i => i.id)).toEqual(['lx-3'])
    f.q.value = 'snd-1'
    expect(f.exact.value?.id).toBe('snd-1')
    expect(f.labels.value.location).toBe('inventory.items.filter-location: Store')
  })
})
