// The rota grid's state: filters kept in the address, a venue's lines in the grid, and the cells picked.
import { nextTick, reactive, ref, computed, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GRID_ANY, type GridCell, type GridChoices, type RotaGrid } from '../../app/utils/rota-grid'
import { useRotaGrid } from '../../app/composables/useRotaGrid'

afterEach(() => vi.unstubAllGlobals())

const choices: GridChoices = { venues: [{ id: 'v1', name: 'Main' }, { id: 'v2', name: 'Studio' }], spaces: [], duties: [], crewCalls: [] }
const grid = { days: ['2026-03-01'], rows: [{ venueId: 'v1', venueName: 'Main', dutyId: 'd1', dutyName: 'Usher', cells: {} }, { venueId: 'v2', venueName: 'Studio', dutyId: 'd1', dutyName: 'Usher', cells: {} }], performances: [{ venueId: 'v1', venueName: 'Main', day: '2026-03-01', shifts: 2, performanceIds: ['p1'] }], can: { manage: true } } as RotaGrid

async function setup(query: Record<string, string> = {}) {
  const route = reactive({ query: { ...query } as Record<string, string | undefined> })
  const replaced: Record<string, unknown>[] = []
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('useDates', () => ({ zone: ref('Europe/London') }))
  vi.stubGlobal('useRoute', () => route)
  const replace = async (to: { query: Record<string, string | undefined> }) => {
    replaced.push(to.query)
    route.query = to.query
  }
  vi.stubGlobal('useRouter', () => ({ replace }))
  vi.stubGlobal('useAPI', async (path: string) => ({ data: ref(path.endsWith('/grid') ? grid : choices), status: ref('success'), error: ref(null), refresh: async () => {} }))
  return { rota: await useRotaGrid(), route, replaced }
}

describe('filters in the address', () => {
  it('reads the range from the address, else a fortnight from today', async () => {
    const set = await setup({ from: '2026-03-01', to: '2026-03-05' })
    expect(set.rota.range.value).toEqual({ start: '2026-03-01', end: '2026-03-05' })
    const open = await setup({ from: '2026-03-01' })
    expect(open.rota.range.value).toEqual({ start: '2026-03-01', end: '2026-03-14' })
    const none = await setup()
    expect(none.rota.range.value.end > none.rota.range.value.start).toBe(true)
  })

  it('writes the range back, leaving out what is empty', async () => {
    const { rota, replaced } = await setup({ venue: 'v1' })
    rota.range.value = { start: '2026-04-01', end: '2026-04-09' }
    expect(replaced.at(-1)).toEqual({ venue: 'v1', from: '2026-04-01', to: '2026-04-09' })
    rota.range.value = { start: '2026-04-01', end: '' }
    expect(replaced.at(-1)).toMatchObject({ from: '2026-04-01', to: '2026-04-01' })
    rota.range.value = { start: '', end: '' }
    expect(replaced.at(-1)).toMatchObject({ from: undefined, to: undefined })
  })

  it('reads and writes each choice, with any meaning no filter', async () => {
    const { rota, replaced } = await setup({ call: 'c1' })
    expect(rota.crewCall.value).toBe('c1')
    expect(rota.venue.value).toBe(GRID_ANY)
    rota.duty.value = 'd1'
    expect(replaced.at(-1)).toMatchObject({ call: 'c1', duty: 'd1' })
    rota.crewCall.value = GRID_ANY
    expect(replaced.at(-1)).toMatchObject({ call: undefined, duty: 'd1' })
  })

  it('reads and writes the unfilled switch', async () => {
    const { rota, replaced } = await setup()
    expect(rota.unfilled.value).toBe(false)
    rota.unfilled.value = true
    expect(replaced.at(-1)).toMatchObject({ unfilled: '1' })
    expect(rota.unfilled.value).toBe(true)
    rota.unfilled.value = false
    expect(rota.unfilled.value).toBe(false)
  })

  it('builds the grid query from the choices made', async () => {
    const { rota } = await setup({ from: '2026-03-01', to: '2026-03-02', venue: 'v2', unfilled: '1' })
    expect(rota.query.value).toEqual({ from: '2026-03-01', to: '2026-03-02', crewCallId: undefined, venueId: 'v2', dutyId: undefined, unfilled: '1' })
  })
})

describe('venues and picked cells', () => {
  it('gives every venue its rows and its nights, or just the one chosen', async () => {
    const all = (await setup()).rota.venues.value
    expect(all.map(v => v.id)).toEqual(['v1', 'v2'])
    expect(all[0]!.rows).toHaveLength(1)
    expect(Object.keys(all[0]!.performances)).toEqual(['2026-03-01'])
    expect(all[1]!.performances).toEqual({})
    expect((await setup({ venue: 'v2' })).rota.venues.value.map(v => v.id)).toEqual(['v2'])
  })

  it('toggles a cell picked, and forgets them when the filters change', async () => {
    const { rota, route } = await setup()
    const cell: GridCell = { venueId: 'v1', dutyId: 'd1', day: '2026-03-01' }
    rota.togglePick(cell)
    rota.togglePick({ ...cell, day: '2026-03-02' })
    expect(rota.isPicked({ ...cell })).toBe(true)
    expect(rota.picked.value).toHaveLength(2)
    rota.togglePick({ ...cell })
    expect(rota.isPicked(cell)).toBe(false)
    expect(rota.picked.value).toHaveLength(1)
    route.query = { ...route.query, venue: 'v1' }
    await nextTick()
    expect(rota.picked.value).toEqual([])
  })
})
