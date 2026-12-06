// A value kept in the address and the search built on it, with Nuxt's router stood in for.
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import type { WritableComputedRef } from 'vue'
import { useQueryParam } from '../../app/composables/useQueryParam'
import { useSearchInAddress } from '../../app/composables/useSearchInAddress'

afterEach(() => vi.unstubAllGlobals())

function stubRouter(query: Record<string, string | string[] | undefined>) {
  const route = reactive({ query })
  const replaced: Record<string, unknown>[] = []
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: ({ query: next }: { query: Record<string, string | undefined> }) => {
    replaced.push(next)
    route.query = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as typeof query
  } }))
  vi.stubGlobal('useQueryParam', useQueryParam)
  return { route, replaced }
}

describe('a value kept in the address', () => {
  it('reads the address, and the fallback when it names nothing or something not allowed', () => {
    stubRouter({ state: 'open', view: 'nonsense', many: ['a', 'b'] })
    expect(useQueryParam('state', { fallback: 'all' }).value).toBe('open')
    expect(useQueryParam('view', { fallback: 'mine', allowed: ['mine', 'all'] }).value).toBe('mine')
    expect(useQueryParam('many', { fallback: 'all' }).value).toBe('all')
    expect(useQueryParam('missing', { fallback: 'all' }).value).toBe('all')
  })

  it('holds any string unless the page names the values it allows', () => {
    stubRouter({})
    expectTypeOf(useQueryParam('q', { fallback: '' })).toEqualTypeOf<WritableComputedRef<string>>()
    expectTypeOf(useQueryParam('view', { fallback: 'mine', allowed: ['mine', 'all'] as const })).toEqualTypeOf<WritableComputedRef<'mine' | 'all'>>()
  })

  it('writes to the address, keeping the other keys, and leaves the key out for the fallback', () => {
    const { route, replaced } = stubRouter({ q: 'arden', state: 'open' })
    const state = useQueryParam('state', { fallback: 'all' })
    state.value = 'closed'
    expect(replaced.at(-1)).toEqual({ q: 'arden', state: 'closed' })
    state.value = 'all'
    expect(route.query).toEqual({ q: 'arden' })
  })
})

describe('a search kept in the address', () => {
  it('opens its box when the address already holds words, and clears both', () => {
    const { route } = stubRouter({ q: 'arden' })
    const { search, searching, clearSearch } = useSearchInAddress()
    expect([search.value, searching.value]).toEqual(['arden', true])
    clearSearch()
    expect([search.value, searching.value, route.query]).toEqual(['', false, {}])
  })
})
