// The board's menus (screen 3): what a tray entry, a placed row and a warning offer, by what the viewer may do.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { TrayEntry } from '../../shared/board'
import type { Warning } from '../../shared/warnings'
import { useBoardMenus, type Joining, type Weighing } from '../../app/composables/useBoardMenus'
import type { Placed } from '../../app/composables/usePlacedToday'

afterEach(() => vi.unstubAllGlobals())

const entry = (over: Partial<TrayEntry> = {}): TrayEntry => ({ id: 'ppe_1', title: 'Night Music', state: 'candidate', minutes: 90, shape: 'timed', performancesWanted: 2, placed: 0, inTray: true, ...over })
const warning = (over: Partial<Warning> = {}) => ({ key: 'w1', kind: 'changeover', hard: false, note: false, acknowledged: null, with: { type: 'x', id: 'x', label: null }, ...over }) as unknown as Warning
const placed = (over: Partial<Placed> = {}, item: object = {}): Placed => ({
  item: { from: 1000, record: { id: 'prf_1' }, lineUp: [], placement: { warnings: [] }, ...item },
  spaceId: 'spc_1', space: 'Hall', title: 'Night Music', hard: false, pencil: false, movable: true, ...over,
}) as unknown as Placed

function menus(may = { manage: true, manageEntries: true }, hasSlots = false) {
  stubApp(null)
  const seen = { placed: [] as unknown[], slotted: [] as unknown[], joined: [] as Joining[], weighed: [] as Weighing[], decided: [] as string[], sent: [] as unknown[], removed: [] as unknown[] }
  const writes = {
    decide: async (_: unknown, d: string) => { seen.decided.push(d); return true },
    remove: async (x: unknown) => { seen.removed.push(['remove', x]); return true },
    rubOut: async (x: unknown) => { seen.removed.push(['rub-out', x]); return true },
    leave: async (x: unknown) => { seen.removed.push(['leave', x]); return true },
    send: async (...a: unknown[]) => { seen.sent.push(a); return true },
  }
  const m = useBoardMenus({
    may: () => may, hasSlots: () => hasSlots, writes,
    place: to => seen.placed.push(to), toSlot: e => seen.slotted.push(e.id), join: e => seen.joined.push(e), weigh: w => seen.weighed.push(w),
  })
  return { ...m, seen }
}
const labels = (items: { label?: string }[]) => items.map(i => i.label)
const pick = (items: { label?: string, onSelect?: unknown }[], label: string) => (items.find(i => i.label === label)!.onSelect as () => void)()

describe('useBoardMenus', () => {
  it('offers a candidate pencilling, the line-up and the decisions, and a slot only when there are slots', () => {
    const { entryActions, seen } = menus()
    const items = entryActions(entry())
    expect(labels(items)).toEqual(['programme-planning.entry-page.open', 'programme-planning.pencil.add', 'programme-planning.line-up.pencil-open', 'programme-planning.decide.accept', 'programme-planning.decide.decline', 'programme-planning.decide.withdraw'])
    pick(items, 'programme-planning.pencil.add')
    pick(items, 'programme-planning.line-up.pencil-open')
    pick(items, 'programme-planning.decide.accept')
    expect(seen.placed).toEqual([{ kind: 'pencil', entryId: 'ppe_1', title: 'Night Music' }])
    expect(seen.joined).toEqual([{ id: 'ppe_1', title: 'Night Music', pencil: true }])
    expect(seen.decided).toEqual(['accept'])
    expect(labels(menus(undefined, true).entryActions(entry()))).toContain('programme-planning.slot.pencil-in')
  })

  it('offers an accepted entry placing, a slot, the line-up and withdrawing', () => {
    const { entryActions, seen } = menus(undefined, true)
    const items = entryActions(entry({ state: 'accepted' }))
    expect(labels(items)).toEqual(['programme-planning.entry-page.open', 'programme-planning.placement.place', 'programme-planning.slot.place-in', 'programme-planning.line-up.open', 'programme-planning.decide.withdraw'])
    pick(items, 'programme-planning.placement.place')
    pick(items, 'programme-planning.slot.place-in')
    pick(items, 'programme-planning.line-up.open')
    pick(items, 'programme-planning.decide.withdraw')
    expect(seen.placed).toEqual([{ kind: 'place', entryId: 'ppe_1', title: 'Night Music' }])
    expect(seen.slotted).toEqual(['ppe_1'])
    expect(seen.joined).toEqual([{ id: 'ppe_1', title: 'Night Music' }])
    expect(seen.decided).toEqual(['withdraw'])
  })

  it('only opens the entry for somebody who may not decide', () => {
    expect(labels(menus({ manage: false, manageEntries: false }).entryActions(entry()))).toEqual(['programme-planning.entry-page.open'])
  })

  it('moves and removes a placement or a pencil, and takes an act out of a line-up', () => {
    const { placedActions, seen } = menus()
    const performance = placedActions(placed())
    pick(performance, 'programme-planning.placement.move')
    pick(performance, 'programme-planning.placement.remove')
    const pencil = placedActions(placed({ pencil: true }, { record: { id: 'pppc_1' }, placement: null, lineUp: [{ itemId: 'li_1', title: 'Act', pencil: true }, { itemId: 'li_2', title: 'Duo', pencil: false }] }))
    pick(pencil, 'programme-planning.placement.move')
    pick(pencil, 'programme-planning.pencil.remove')
    pick(pencil, 'programme-planning.line-up.rub-out {"title":"Act"}')
    pick(pencil, 'programme-planning.line-up.remove {"title":"Duo"}')
    expect(seen.placed).toEqual([
      { kind: 'move', performanceId: 'prf_1', title: 'Night Music', spaceId: 'spc_1', startsAt: 1000 },
      { kind: 'move-pencil', pencilId: 'pppc_1', title: 'Night Music', spaceId: 'spc_1', startsAt: 1000 },
    ])
    expect(seen.removed).toEqual([
      ['remove', { id: 'prf_1', title: 'Night Music' }],
      ['rub-out', { id: 'pppc_1', title: 'Night Music' }],
      ['rub-out', { id: 'li_1', title: 'Act' }],
      ['leave', { itemId: 'li_2', title: 'Duo', pencil: false }],
    ])
    expect(placedActions(placed({ movable: false }))).toEqual([])
    expect(menus({ manage: false, manageEntries: true }).placedActions(placed())).toEqual([])
  })

  it('acknowledges a soft warning once weighed, withdraws an acknowledgement, and offers nothing for a hard one or a note', () => {
    const { acknowledging, placedActions, seen } = menus()
    pick(acknowledging(warning(), 'Night Music'), 'programme-planning.acknowledge.open {"warning":"programme-planning.warnings.changeover"}')
    expect(seen.weighed).toEqual([{ key: 'w1', warning: 'programme-planning.warnings.changeover', title: 'Night Music' }])
    pick(acknowledging(warning({ acknowledged: { note: null } as never }), 'Night Music'), 'programme-planning.acknowledge.withdraw {"warning":"programme-planning.warnings.changeover"}')
    expect(seen.sent[0]).toEqual(['/acknowledgements', 'POST', { key: 'w1', withdraw: true }, expect.stringContaining('programme-planning.acknowledge.withdrawn')])
    expect(acknowledging(warning({ note: true }), 'x')).toEqual([])
    expect(acknowledging(warning({ kind: 'space-taken' }), 'x')).toEqual([])
    expect(labels(placedActions(placed({}, { placement: { warnings: [warning()] } })))).toHaveLength(3)
    expect(menus({ manage: false, manageEntries: true }).acknowledging(warning(), 'x')).toEqual([])
  })
})
