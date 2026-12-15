// "Placed on this day": the day's placements in time order, the words each says and what a drag asks for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { BoardAnswer, BoardItem, TrayEntry } from '../../shared/board'
import type { Warning } from '../../shared/warnings'
import { usePlacedToday } from '../../app/composables/usePlacedToday'

vi.mock('../../app/composables/useWarningWords', () => ({ useWarningWords: () => (w: Warning) => `warn:${w.code}` }))
afterEach(() => vi.unstubAllGlobals())

const warning = (code: string, over: Partial<Warning> = {}) => ({ code, hard: false, acknowledged: false, ...over }) as unknown as Warning
const item = (id: string, from: number, over: Partial<BoardItem> = {}): BoardItem => ({ kind: 'performance-draft', module: 'pp', from, to: from + 3_600_000, day: '2026-03-01', lastDay: '2026-03-01', yields: false, record: { type: 'core.performance', id }, label: null, placement: { entryId: `e-${id}`, title: `Act ${id}`, warnings: [], preferMet: false }, pencil: null, lineUp: [], ...over })
const pencilItem = (id: string, from: number, option = 1): BoardItem => item(id, from, { kind: 'pencil', record: { type: 'pp.pencil', id }, placement: null, pencil: { entryId: `e-${id}`, title: `Pencil ${id}`, option, warnings: [warning('clash')] } })
const board = (items: BoardItem[]): BoardAnswer => ({ plan: { id: 'p', version: 1, state: 'draft', boardFrom: '', boardTo: '' }, days: [], before: null, after: null, spaces: [{ id: 's1', name: 'Main stage' }], occupancy: [{ spaceId: 's1', items }] }) as unknown as BoardAnswer
const day = { day: '2026-03-01', start: 0, end: 1 }
const tray: TrayEntry[] = [
  { id: 't1', title: 'Quartet', state: 'accepted', minutes: 30, shape: 'timed', performancesWanted: 1, placed: 0, inTray: true },
  { id: 't2', title: 'Soloist', state: 'candidate', minutes: 20, shape: 'timed', performancesWanted: 1, placed: 0, inTray: true },
]

function setup(items: BoardItem[], current: typeof day | null = day) {
  stubApp(null)
  vi.stubGlobal('useDates', () => ({ time: (ms: number) => `t${ms / 3_600_000}` }))
  return usePlacedToday(() => board(items), () => current, () => tray)
}

describe('placed', () => {
  it('lists the day\'s placements and pencils in time order, with what each is', () => {
    const { placed } = setup([item('b', 7_200_000, { placement: { entryId: 'e', title: 'Late', warnings: [warning('x', { hard: true })], preferMet: false } }), pencilItem('a', 3_600_000), item('c', 0, { day: '2026-03-02' }), item('d', 1, { placement: null })])
    expect(placed.value.map(p => p.item.record.id)).toEqual(['a', 'b'])
    expect(placed.value[0]).toMatchObject({ title: 'Pencil a', pencil: true, movable: true, hard: false, space: 'Main stage', spaceId: 's1' })
    expect(placed.value[1]).toMatchObject({ title: 'Late', pencil: false, movable: true, hard: true })
  })

  it('is empty without a board or a day, and does not move a scheduled performance', () => {
    expect(setup([item('a', 0)], null).placed.value).toEqual([])
    const { placed } = setup([item('s', 0, { kind: 'performance' })])
    expect(placed.value[0]!.movable).toBe(false)
  })
})

describe('words', () => {
  it('says the time, space and state, with prefer-met, the line-up and each warning once', () => {
    const plain = setup([item('a', 3_600_000)])
    expect(plain.words(plain.placed.value[0]!)).toBe('t1–t2 · Main stage · programme-planning.placement.draft')
    const full = setup([item('a', 3_600_000, { kind: 'performance', lineUp: [{ itemId: 'i', entryId: 'x', title: 'Duo', pencil: false }, { itemId: 'j', entryId: 'y', title: 'Trio', pencil: true }], placement: { entryId: 'e', title: 'A', preferMet: true, warnings: [warning('late'), warning('late'), warning('loud', { acknowledged: true })] } })])
    const text = full.words(full.placed.value[0]!)
    expect(text).toContain('programme-planning.placement.scheduled')
    expect(text).toContain('programme-planning.warnings.prefer-met')
    expect(text).toContain('Duo, programme-planning.line-up.pencilled-act {\\"title\\":\\"Trio\\"}')
    expect(text.match(/warn:late/g)).toHaveLength(1)
    expect(text).toContain('programme-planning.warnings.acknowledged {"warning":"warn:loud"}')
  })

  it('names a pencil by its option', () => {
    const first = setup([pencilItem('a', 0, 1), pencilItem('b', 1, 2)])
    expect(first.words(first.placed.value[0]!)).toContain('programme-planning.pencil.word {"option":1}')
    expect(first.words(first.placed.value[1]!)).toContain('programme-planning.pencil.option {"option":2}')
    expect(first.words(first.placed.value[0]!)).toContain('warn:clash')
  })
})

describe('targetOf', () => {
  it('places an accepted entry and pencils any other, and ignores one not in the tray', () => {
    const { targetOf } = setup([])
    expect(targetOf({ kind: 'entry', id: 't1' })).toEqual({ kind: 'place', entryId: 't1', title: 'Quartet' })
    expect(targetOf({ kind: 'candidate', id: 't2' })).toEqual({ kind: 'pencil', entryId: 't2', title: 'Soloist' })
    expect(targetOf({ kind: 'entry', id: 'nope' })).toBeNull()
  })

  it('moves a placed block or a pencil to where it is dropped', () => {
    const { targetOf } = setup([item('a', 3_600_000), pencilItem('p', 0)])
    expect(targetOf({ kind: 'block', id: 'a' } as never)).toEqual({ kind: 'move', performanceId: 'a', title: 'Act a', spaceId: 's1', startsAt: 3_600_000 })
    expect(targetOf({ kind: 'block', id: 'p' } as never)).toMatchObject({ kind: 'move-pencil', pencilId: 'p' })
    expect(targetOf({ kind: 'block', id: 'zz' } as never)).toBeNull()
  })
})

describe('hostsFor', () => {
  it('offers the day\'s other performances, with their time and space', () => {
    const { hostsFor } = setup([item('a', 3_600_000, { record: { type: 'core.performance', id: 'perf-a' } }), item('b', 7_200_000, { record: { type: 'core.performance', id: 'perf-b' }, placement: null, label: 'Opening night' }), item('c', 0, { record: { type: 'core.performance', id: 'perf-c' }, placement: null, label: null }), pencilItem('p', 0)])
    expect(hostsFor('e-a')).toEqual([{ value: 'perf-b', label: 'Opening night · t2–t3 · Main stage' }])
    expect(hostsFor('other').map(h => h.value)).toEqual(['perf-a', 'perf-b'])
  })

  it('offers nothing without a day', () => {
    expect(setup([item('a', 0)], null).hostsFor('x')).toEqual([])
  })
})
