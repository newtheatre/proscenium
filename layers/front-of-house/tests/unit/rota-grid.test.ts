// The rota grid's filters, kept in the address; its venues' lines; and the cells picked.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useRotaGrid } from '../../app/composables/useRotaGrid'
import type { GridChoices, RotaGrid } from '../../app/utils/rota-grid'

afterEach(() => vi.unstubAllGlobals())

const grid: RotaGrid = {
  days: ['2026-12-01'],
  rows: [{ venueId: 'main', venueName: 'Main', dutyId: 'usher', dutyName: 'Usher', cells: {} }, { venueId: 'studio', venueName: 'Studio', dutyId: 'usher', dutyName: 'Usher', cells: {} }],
  performances: [{ venueId: 'main', venueName: 'Main', day: '2026-12-01', shifts: 3, performanceIds: ['p1'] }],
  can: { manage: true },
}
const choices: GridChoices = { venues: [{ id: 'main', name: 'Main' }, { id: 'studio', name: 'Studio' }], spaces: [], duties: [], crewCalls: [] }

async function gridOf(initial: Record<string, string | undefined>) {
  stubApp(null)
  const route = reactive({ query: { ...initial } as Record<string, string | undefined> })
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('useDates', () => ({ zone: computed(() => 'Europe/London') }))
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: (to: { query: Record<string, string | undefined> }) => { route.query = to.query } }))
  const answers = [grid, choices]
  vi.stubGlobal('useAPI', async () => ({ data: ref(answers.shift()), status: ref('success'), error: ref(null), refresh: async () => {} }))
  return { route, grid: await useRotaGrid() }
}

describe('useRotaGrid', () => {
  it('reads the filters from the address, a fortnight from the first night when none are chosen', async () => {
    const { grid: g } = await gridOf({ from: '2026-12-01', venue: 'main', unfilled: '1' })
    expect(g.range.value).toEqual({ start: '2026-12-01', end: '2026-12-14' })
    expect(g.query.value).toEqual({ from: '2026-12-01', to: '2026-12-14', crewCallId: undefined, venueId: 'main', dutyId: undefined, unfilled: '1' })
    expect([g.crewCall.value, g.duty.value, g.unfilled.value]).toEqual(['any', 'any', true])
    const { grid: none } = await gridOf({})
    expect(none.range.value.start).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('writes the filters back, leaving out what is "any"', async () => {
    const { grid: g, route } = await gridOf({ venue: 'main' })
    g.range.value = { start: '2026-12-02', end: '' }
    g.venue.value = 'any'
    g.duty.value = 'usher'
    g.unfilled.value = true
    expect(route.query).toEqual({ from: '2026-12-02', to: '2026-12-02', venue: undefined, duty: 'usher', unfilled: '1' })
    g.unfilled.value = false
    g.range.value = { start: '', end: '' }
    expect(route.query).toEqual(expect.objectContaining({ from: undefined, to: undefined, unfilled: undefined }))
  })

  it('gives every venue in view a line, with its rows and its nights', async () => {
    const { grid: g } = await gridOf({})
    expect(g.venues.value.map(v => [v.id, v.rows.length, Object.keys(v.performances)])).toEqual([['main', 1, ['2026-12-01']], ['studio', 1, []]])
    const { grid: one } = await gridOf({ venue: 'studio' })
    expect(one.venues.value.map(v => v.id)).toEqual(['studio'])
  })

  it('picks and unpicks cells, and forgets them when the filters change', async () => {
    const { grid: g } = await gridOf({ from: '2026-12-01' })
    const cell = { venueId: 'main', dutyId: 'usher', day: '2026-12-01' }
    g.togglePick(cell)
    g.togglePick({ ...cell, dutyId: null })
    expect(g.isPicked({ ...cell })).toBe(true)
    g.togglePick(cell)
    expect(g.picked.value).toEqual([{ ...cell, dutyId: null }])
    g.duty.value = 'usher'
    await nextTick()
    expect(g.picked.value).toEqual([])
  })
})
