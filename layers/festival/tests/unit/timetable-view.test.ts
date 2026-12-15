// The timetable's List or Grid: the address first, then the visitor's last choice, then the screen's width.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { timetableViewOf, TIMETABLE_VIEW_COOKIE, useFestivalTimetableView } from '../../app/composables/useFestivalTimetableView'

afterEach(() => vi.unstubAllGlobals())

function setUp(query: Record<string, string>, cookie: string | null = null) {
  const kept = ref<string | null>(cookie)
  const route = { query }
  const replaced: Record<string, unknown>[] = []
  const named: string[] = []
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: async (to: { query: Record<string, unknown> }) => { replaced.push(to.query) } }))
  vi.stubGlobal('useCookie', (name: string) => {
    named.push(name)
    return kept
  })
  return { kept, replaced, named }
}

describe('timetableViewOf', () => {
  it('takes only list or grid', () => {
    expect(timetableViewOf('list')).toBe('list')
    expect(timetableViewOf('grid')).toBe('grid')
    expect(timetableViewOf('table')).toBeNull()
    expect(timetableViewOf(undefined)).toBeNull()
  })
})

describe('useFestivalTimetableView', () => {
  it('follows the address over the kept choice, and the kept choice over nothing', () => {
    setUp({ view: 'list' }, 'grid')
    expect(useFestivalTimetableView().view.value).toBe('list')
    setUp({ day: '2027-06-01' }, 'grid')
    expect(useFestivalTimetableView().view.value).toBe('grid')
    setUp({}, 'nonsense')
    expect(useFestivalTimetableView().view.value).toBeNull()
  })

  it('keeps a choice in its cookie and the address, and forgets it when neither is chosen', () => {
    const { kept, replaced, named } = setUp({ tag: 'music' })
    const { choose } = useFestivalTimetableView()
    expect(named).toEqual([TIMETABLE_VIEW_COOKIE])
    choose('grid')
    expect(kept.value).toBe('grid')
    expect(replaced.at(-1)).toEqual({ tag: 'music', view: 'grid' })
    choose(undefined)
    expect(kept.value).toBeNull()
    expect(replaced.at(-1)).toEqual({ tag: 'music', view: undefined })
  })
})
