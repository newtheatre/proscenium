// The companies lists' search kept in the address: read from ?q=, written back with replace, cleared.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { useSearchInAddress } from '../../app/composables/useSearchInAddress'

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

describe('useSearchInAddress', () => {
  it('opens the search when the address already holds one', () => {
    stubRouter({ q: 'players' })
    const { search, searching } = useSearchInAddress()
    expect(search.value).toBe('players')
    expect(searching.value).toBe(true)
  })

  it('ignores a repeated q and starts closed', () => {
    stubRouter({ q: ['a', 'b'] })
    const { search, searching } = useSearchInAddress()
    expect(search.value).toBe('')
    expect(searching.value).toBe(false)
  })

  it('writes the search into the address, keeping the rest, and clears it', () => {
    const { route, replace } = stubRouter({ tab: 'live' })
    const { search, searching, clearSearch } = useSearchInAddress()
    search.value = 'hire'
    expect(replace).toHaveBeenLastCalledWith({ query: { tab: 'live', q: 'hire' } })
    searching.value = true
    clearSearch()
    expect(replace).toHaveBeenLastCalledWith({ query: { tab: 'live', q: undefined } })
    expect(route.query.q).toBeUndefined()
    expect(searching.value).toBe(false)
  })
})
