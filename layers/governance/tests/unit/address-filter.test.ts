// A list's filter kept in the address: read from the query, written back with replace.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive } from 'vue'
import { useAddressFilter } from '../../app/composables/useAddressFilter'

function stubRouter(query: Record<string, unknown>) {
  const route = reactive({ query })
  const replace = vi.fn(async (to: { query: Record<string, unknown> }) => {
    route.query = to.query
  })
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace }))
  return { route, replace }
}

afterEach(() => vi.unstubAllGlobals())

describe('useAddressFilter', () => {
  it('reads the value from the address, or the default when it is missing or not a single word', () => {
    stubRouter({ kind: 'policy', q: ['a', 'b'] })
    expect(useAddressFilter('kind', 'all').value).toBe('policy')
    expect(useAddressFilter('q', '').value).toBe('')
    expect(useAddressFilter('body', 'all').value).toBe('all')
  })

  it('writes a choice into the address, keeping the rest, and drops the key for the default', () => {
    const { route, replace } = stubRouter({ q: 'budget' })
    const kind = useAddressFilter('kind', 'all')
    kind.value = 'minutes'
    expect(replace).toHaveBeenLastCalledWith({ query: { q: 'budget', kind: 'minutes' } })
    expect(kind.value).toBe('minutes')
    kind.value = 'all'
    expect(replace).toHaveBeenLastCalledWith({ query: { q: 'budget', kind: undefined } })
    expect(route.query.kind).toBeUndefined()
  })
})
