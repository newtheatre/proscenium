// PP-04 and PP-12 by pointer: reading what was dragged and where, the start a drop snaps to, and the write it makes.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { HOUR_PX, blockDropKey, dragKey, dropKey, dropStart, readDragKey, readDropKey, readSlotKey, slotDropKey, writeFor, type Dragged } from '../../app/utils/boardDrop'
import { useBoardDrag, type DragEnd } from '../../app/composables/useBoardDrag'
import { usePlanBoard } from '../../app/composables/usePlanBoard'

afterEach(() => vi.unstubAllGlobals())

const HOUR = 3_600_000
const day = { day: '2027-01-12', start: Date.UTC(2027, 0, 12, 10), end: Date.UTC(2027, 0, 12, 23) }

describe('the drop helpers', () => {
  it('round-trips what was dragged and where it went, and ignores anything else', () => {
    expect(readDragKey(dragKey({ kind: 'entry', id: 'ppe_1' }))).toEqual({ kind: 'entry', id: 'ppe_1' })
    expect(readDragKey(dragKey({ kind: 'placement', id: 'prf_1' }))).toEqual({ kind: 'placement', id: 'prf_1' })
    expect(readDragKey(dragKey({ kind: 'pencil', id: 'pppc_1' }))).toEqual({ kind: 'pencil', id: 'pppc_1' })
    expect(readDragKey('day:2027-01-12')).toBeNull()
    expect(readDragKey(7)).toBeNull()
    expect(readDropKey(dropKey('spc_1'))).toBe('spc_1')
    expect(readDropKey('entry:x')).toBeNull()
    // P4: a slot's band is its own drop target, never read as a space.
    expect(readSlotKey(slotDropKey('ppsl_1'))).toBe('ppsl_1')
    expect(readDropKey(slotDropKey('ppsl_1'))).toBeNull()
    expect(readSlotKey(dropKey('spc_1'))).toBeNull()
  })

  it('snaps a drop to the quarter hour and keeps it inside the day', () => {
    expect(dropStart({ blockTop: 100 + 9 * HOUR_PX + 5, columnTop: 100, dayStart: day.start, dayEnd: day.end })).toBe(day.start + 9 * HOUR)
    expect(dropStart({ blockTop: 100 + 2.6 * HOUR_PX, columnTop: 100, dayStart: day.start, dayEnd: day.end })).toBe(day.start + 2.5 * HOUR)
    expect(dropStart({ blockTop: 40, columnTop: 100, dayStart: day.start, dayEnd: day.end })).toBe(day.start)
    expect(dropStart({ blockTop: 100 + 40 * HOUR_PX, columnTop: 100, dayStart: day.start, dayEnd: day.end })).toBe(day.end - HOUR / 4)
  })
})

describe('writeFor', () => {
  it('sends each target to its own route', () => {
    expect(writeFor({ kind: 'place', entryId: 'e', title: 'T' })).toMatchObject({ path: '/placements', method: 'POST', body: { entryId: 'e' } })
    expect(writeFor({ kind: 'pencil', entryId: 'e', title: 'T' })).toMatchObject({ path: '/pencils', method: 'POST', done: 'programme-planning.pencil.pencilled' })
    expect(writeFor({ kind: 'move', performanceId: 'p', title: 'T', spaceId: 's', startsAt: 0 })).toMatchObject({ path: '/placements/p', method: 'PATCH' })
    expect(writeFor({ kind: 'move-pencil', pencilId: 'c', title: 'T', spaceId: 's', startsAt: 0 })).toMatchObject({ path: '/pencils/c', method: 'PATCH' })
  })
})

const targetOf = (d: Dragged) => d.kind === 'entry'
  ? { kind: 'place' as const, entryId: d.id, title: `Title ${d.id}` }
  : d.kind === 'candidate'
    ? { kind: 'pencil' as const, entryId: d.id, title: `Title ${d.id}` }
    : d.kind === 'pencil'
      ? { kind: 'move-pencil' as const, pencilId: d.id, title: `Title ${d.id}`, spaceId: 's', startsAt: 0 }
      : { kind: 'move' as const, performanceId: d.id, title: `Title ${d.id}`, spaceId: 's', startsAt: 0 }

describe('useBoardDrag', () => {
  const drop = (source: string, target: string | null, top = 100 + 9 * HOUR_PX, canceled = false): DragEnd => ({
    canceled,
    operation: {
      source: { id: source },
      target: target ? { id: target, element: { getBoundingClientRect: () => ({ top: 100 }) } as unknown as Element } : null,
      shape: { current: { boundingRectangle: { top } } },
    },
  })

  it('places a tray entry and moves a placement with the board version, and does nothing for a cancelled or stray drop', async () => {
    const app = stubApp({})
    const reload = vi.fn(async () => {})
    const board = usePlanBoard(() => 'ppp_1', () => 4, reload)
    const { onDragEnd } = useBoardDrag(() => day, targetOf, board, () => {})
    await onDragEnd(drop(dragKey({ kind: 'entry', id: 'ppe_1' }), dropKey('spc_1')))
    expect(app.calls[0]).toMatchObject({ path: '/api/programme-planning/plans/ppp_1/placements', options: { method: 'POST', body: { entryId: 'ppe_1', spaceId: 'spc_1', startsAt: day.start + 9 * HOUR, version: 4 } } })
    await onDragEnd(drop(dragKey({ kind: 'placement', id: 'prf_1' }), dropKey('spc_2')))
    expect(app.calls[1]).toMatchObject({ path: '/api/programme-planning/plans/ppp_1/placements/prf_1', options: { method: 'PATCH', body: { spaceId: 'spc_2', version: 4 } } })
    await onDragEnd(drop(dragKey({ kind: 'candidate', id: 'ppe_2' }), dropKey('spc_1')))
    expect(app.calls[2]).toMatchObject({ path: '/api/programme-planning/plans/ppp_1/pencils', options: { method: 'POST', body: { entryId: 'ppe_2', spaceId: 'spc_1' } } })
    expect(app.toasts.map(x => x.title)).toEqual(['programme-planning.placement.placed {"title":"Title ppe_1"}', 'programme-planning.placement.moved {"title":"Title prf_1"}', 'programme-planning.pencil.pencilled {"title":"Title ppe_2"}'])
    expect(onDragEnd(drop(dragKey({ kind: 'entry', id: 'ppe_1' }), dropKey('spc_1'), 0, true))).toBeUndefined()
    expect(onDragEnd(drop(dragKey({ kind: 'entry', id: 'ppe_1' }), null))).toBeUndefined()
    expect(app.calls).toHaveLength(3)
    expect(reload).toHaveBeenCalledTimes(3)
  })

  it('places an accepted entry dropped on a slot and pencils a candidate there (P4, P1)', async () => {
    const app = stubApp({})
    const { onDragEnd } = useBoardDrag(() => day, targetOf, usePlanBoard(() => 'ppp_1', () => 2, vi.fn(async () => {})), () => {})
    await onDragEnd(drop(dragKey({ kind: 'entry', id: 'ppe_1' }), slotDropKey('ppsl_1')))
    await onDragEnd(drop(dragKey({ kind: 'candidate', id: 'ppe_2' }), slotDropKey('ppsl_1')))
    expect(onDragEnd(drop(dragKey({ kind: 'pencil', id: 'pppc_1' }), slotDropKey('ppsl_1')))).toBeUndefined()
    expect(app.calls.map(c => [c.path, c.options.body])).toEqual([
      ['/api/programme-planning/plans/ppp_1/slots/ppsl_1/place', { entryId: 'ppe_1', version: 2 }],
      ['/api/programme-planning/plans/ppp_1/slots/ppsl_1/pencil', { entryId: 'ppe_2', version: 2 }],
    ])
    expect(app.toasts.map(x => x.title)).toEqual(['programme-planning.slot.placed {"title":"Title ppe_1"}', 'programme-planning.pencil.pencilled {"title":"Title ppe_2"}'])
  })

  it('offers an accepted entry dropped on a show its line-up, writing nothing until confirmed, and ignores anything else dropped there (PP-18)', () => {
    const app = stubApp({})
    const join = vi.fn()
    const { onDragEnd } = useBoardDrag(() => day, targetOf, usePlanBoard(() => 'ppp_1', () => 6, vi.fn(async () => {})), join)
    expect(onDragEnd(drop(dragKey({ kind: 'entry', id: 'ppe_1' }), blockDropKey('prf_9')))).toBeUndefined()
    expect(join).toHaveBeenCalledWith({ id: 'ppe_1', title: 'Title ppe_1' }, 'prf_9')
    onDragEnd(drop(dragKey({ kind: 'candidate', id: 'ppe_2' }), blockDropKey('prf_9')))
    onDragEnd(drop(dragKey({ kind: 'placement', id: 'prf_1' }), blockDropKey('prf_9')))
    expect(join).toHaveBeenCalledOnce()
    expect(app.calls).toHaveLength(0)
  })

  it('says a refusal and reloads the board', async () => {
    const app = stubApp({}, { fail: () => ({ reason: 'Someone else changed the plan just now.', remedy: 'The board has been reloaded; try again.', status: 409 }) })
    const reload = vi.fn(async () => {})
    const { onDragEnd } = useBoardDrag(() => day, d => ({ ...targetOf(d), title: 'Hamlet' }), usePlanBoard(() => 'ppp_1', () => 1, reload), () => {})
    expect(await onDragEnd(drop(dragKey({ kind: 'placement', id: 'prf_1' }), dropKey('spc_1')))).toBe(false)
    expect(app.toasts).toEqual([{ title: 'Someone else changed the plan just now.', description: 'The board has been reloaded; try again.', color: 'error' }])
    expect(reload).toHaveBeenCalledOnce()
  })
})
