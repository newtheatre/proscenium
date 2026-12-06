// The Reports lists' search kept in the address: read from ?q=, written back with replace.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { useReportSearch } from '../../app/composables/useReportSearch'

function stubRouter(query: Record<string, unknown>) {
  const route = reactive({ query })
  const replace = vi.fn(async (to: { query: Record<string, unknown> }) => {
    route.query = to.query
  })
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace }))
  return { route, replace }
}

afterEach(() => vi.unstubAllGlobals())

describe('useReportSearch', () => {
  it('opens the search when the address already holds one', () => {
    stubRouter({ q: 'sales' })
    const { search, searching } = useReportSearch()
    expect(search.value).toBe('sales')
    expect(searching.value).toBe(true)
  })

  it('ignores a repeated q and starts closed', () => {
    stubRouter({ q: ['a', 'b'] })
    const { search, searching } = useReportSearch()
    expect(search.value).toBe('')
    expect(searching.value).toBe(false)
  })

  it('writes the search into the address, keeping the rest, and drops it when emptied', () => {
    const { route, replace } = stubRouter({ by: 'performance' })
    const { search } = useReportSearch()
    search.value = 'autumn'
    expect(replace).toHaveBeenLastCalledWith({ query: { by: 'performance', q: 'autumn' } })
    search.value = ''
    expect(replace).toHaveBeenLastCalledWith({ query: { by: 'performance', q: undefined } })
    expect(route.query.q).toBeUndefined()
  })
})
