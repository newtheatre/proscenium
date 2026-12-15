// The search on Grants and Sponsorships: kept in the address, matched against a row's words in any case.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { useFundraisingSearch } from '../../app/composables/useFundraisingSearch'

afterEach(() => vi.unstubAllGlobals())

function setUp(typed: string) {
  const search = ref(typed)
  const searching = ref(!!typed)
  vi.stubGlobal('computed', computed)
  const clearSearch = () => {
    search.value = ''
    searching.value = false
  }
  vi.stubGlobal('useSearchInAddress', () => ({ search, searching, clearSearch }))
  return { search, list: useFundraisingSearch() }
}

describe('useFundraisingSearch', () => {
  it('matches every row while nothing is typed', () => {
    const { list } = setUp('  ')
    expect(list.words.value).toBe('')
    expect(list.matches(null)).toBe(true)
  })

  it('matches a row when any of its words holds the search, in any case, and clears it', () => {
    const { search, list } = setUp(' Arts ')
    expect(list.matches('Roof appeal', 'Arts Council England')).toBe(true)
    expect(list.matches('Roof appeal', null, undefined)).toBe(false)
    search.value = 'roof'
    expect(list.matches('Roof appeal')).toBe(true)
    list.clearSearch()
    expect([search.value, list.searching.value]).toEqual(['', false])
  })
})
