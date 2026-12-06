// Find a time: the choices sent, the days in view, who is at each level over a slot and the times picked.
import { computed, reactive, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useFindATime, type FindOptions, type Found } from '../../app/composables/useFindATime'

afterEach(() => vi.unstubAllGlobals())

const options: FindOptions = { today: '2026-03-02', grid: { step: 30, dayStarts: '08:00', dayEnds: '23:59' }, arrange: true, groups: [], venues: [] }
const piece = (start: number, end: number, level: 'free' | 'maybe' | 'busy', extra: Record<string, string> = {}) => ({ start, end, level, ...extra })
const dates = Array.from({ length: 10 }, (_, i) => `2026-03-${String(i + 2).padStart(2, '0')}`)
const found: Found = {
  dates, step: 30, hidden: 0, best: [],
  people: [{ id: 'a', name: 'Ann', must: true }, { id: 'b', name: 'Bo', must: false }, { id: 'c', name: 'Cy', must: false }],
  weeks: { a: { '2026-03-02': [piece(0, 1440, 'free')] }, b: { '2026-03-02': [piece(0, 600, 'busy', { reason: 'Work' }), piece(600, 1440, 'maybe', { commitment: 'Rehearsal' })] } },
  taken: { '2026-03-02': [{ start: 600, end: 660, label: 'Studio' }, { start: 900, end: 960, label: null }] },
  under18: { lateFinish: 1260, late: { '2026-03-02': ['b'] }, oneToOne: false },
}

async function setup(opts: FindOptions | null = options, phone = false, fail = false) {
  const app = stubApp(null, { reply: () => found, fail: () => fail ? { reason: 'no' } : undefined })
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('useScreenQuery', () => ref(phone))
  vi.stubGlobal('useAPI', async () => ({ data: ref(opts) }))
  vi.stubGlobal('computed', computed)
  return { find: await useFindATime(), app }
}

describe('choices', () => {
  it('start from the week ahead and the grid hours, with late closing pulled back to the half hour', async () => {
    const { find } = await setup()
    expect(find.choices).toMatchObject({ period: { start: '2026-03-02', end: '2026-03-08' }, hoursFrom: '08:00', hoursTo: '23:30', length: 120, must: [] })
    const plain = await setup({ ...options, grid: { step: 30, dayStarts: '10:00', dayEnds: '22:00' } })
    expect(plain.find.choices).toMatchObject({ hoursFrom: '10:00', hoursTo: '22:00' })
    const none = await setup(null)
    expect(none.find.choices).toMatchObject({ period: { start: '', end: '' }, hoursFrom: '09:00', hoursTo: '23:00' })
  })
})

describe('search', () => {
  it('sends the choices and keeps the find, back at the first day', async () => {
    const { find, app } = await setup()
    find.choices.groupIds = ['g1']
    await find.search()
    expect(app.calls[0]).toMatchObject({ path: '/api/availability/find', options: { method: 'POST', body: { groupIds: ['g1'], from: '2026-03-02', to: '2026-03-08', hoursFrom: '08:00', length: 120, roomOptional: false } } })
    expect(find.found.value).toEqual(found)
    expect(find.searching.value).toBe(false)
    expect(find.first.value).toBe(0)
  })

  it('keeps the refusal when the search fails', async () => {
    const { find } = await setup(options, false, true)
    await find.search()
    expect(find.refusal.value).toMatchObject({ reason: 'no' })
    expect(find.found.value).toBeNull()
    expect(find.searching.value).toBe(false)
  })

  it('toggles who must come and searches again', async () => {
    const { find, app } = await setup()
    find.toggleMust('a')
    expect(find.choices.must).toEqual(['a'])
    find.toggleMust('b')
    find.toggleMust('a')
    expect(find.choices.must).toEqual(['b'])
    await vi.waitFor(() => expect(app.calls).toHaveLength(3))
  })
})

describe('days in view', () => {
  it('shows a week, or three days on a phone, and pages within the find', async () => {
    const wide = await setup()
    await wide.find.search()
    expect(wide.find.shown.value).toEqual(dates.slice(0, 7))
    wide.find.move(1)
    expect(wide.find.first.value).toBe(3)
    wide.find.move(1)
    expect(wide.find.first.value).toBe(3)
    wide.find.move(-1)
    expect(wide.find.first.value).toBe(0)
    wide.find.move(-1)
    expect(wide.find.first.value).toBe(0)
    const narrow = await setup(options, true)
    await narrow.find.search()
    expect(narrow.find.shown.value).toEqual(dates.slice(0, 3))
    narrow.find.move(1)
    expect(narrow.find.shown.value).toEqual(dates.slice(3, 6))
  })

  it('shows nothing before a search', async () => {
    const { find } = await setup()
    expect(find.shown.value).toEqual([])
    find.move(1)
    expect(find.first.value).toBe(0)
    expect(find.at('2026-03-02', 0, 60)).toEqual({ free: [], maybe: [], busy: [], unknown: [] })
    expect(find.lateAt({ date: '2026-03-02', end: 1300 })).toEqual([])
    expect(find.mustFails('2026-03-02', 0, 60)).toBe(false)
    expect(find.takenAt('2026-03-02', 0, 60)).toEqual([])
  })
})

describe('a slot', () => {
  async function searched() {
    const s = await setup()
    await s.find.search()
    return s.find
  }

  it('puts each person at their level, with the reason or commitment a reader may see', async () => {
    const find = await searched()
    const at = find.at('2026-03-02', 540, 660)
    expect(at.free).toEqual([{ name: 'Ann', reason: undefined, commitment: undefined }])
    expect(at.busy).toEqual([{ name: 'Bo', reason: 'Work', commitment: undefined }])
    expect(at.unknown).toEqual([{ name: 'Cy', reason: undefined, commitment: undefined }])
    expect(find.at('2026-03-02', 700, 760).maybe).toEqual([{ name: 'Bo', reason: undefined, commitment: 'Rehearsal' }])
  })

  it('counts levels, and says whether someone who must come cannot', async () => {
    const find = await searched()
    expect(find.counts('2026-03-02', 700, 760)).toMatchObject({ free: 1, maybe: 1, unknown: 1, busy: 0 })
    expect(find.mustFails('2026-03-02', 0, 60)).toBe(false)
    expect(find.mustFails('2026-03-03', 0, 60)).toBe(true)
  })

  it('lists what holds the room and the under-18s kept late', async () => {
    const find = await searched()
    expect(find.takenAt('2026-03-02', 630, 700)).toEqual([{ start: 600, end: 660, label: 'Studio' }])
    expect(find.takenAt('2026-03-02', 700, 800)).toEqual([])
    expect(find.lateAt({ date: '2026-03-02', end: 1300 })).toEqual(['Bo'])
    expect(find.lateAt({ date: '2026-03-02', end: 1200 })).toEqual([])
    expect(find.when({ start: 540, end: 660 })).toBe('09:00 to 11:00')
  })

  it('keeps the times picked in order, and drops one picked again', async () => {
    const find = await searched()
    find.pick({ date: '2026-03-03', start: 600, end: 660 })
    find.pick({ date: '2026-03-02', start: 900, end: 960 })
    find.pick({ date: '2026-03-02', start: 600, end: 660 })
    expect(find.picked.value.map(p => `${p.date}@${p.start}`)).toEqual(['2026-03-02@600', '2026-03-02@900', '2026-03-03@600'])
    expect(find.isPicked({ date: '2026-03-02', start: 900 })).toBe(true)
    find.pick({ date: '2026-03-02', start: 900, end: 960 })
    expect(find.isPicked({ date: '2026-03-02', start: 900 })).toBe(false)
    expect(find.picked.value).toHaveLength(2)
  })
})
