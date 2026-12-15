// W1 to W8, W10 and W11: what stands in a placement's way, from the space's occupancy and the entry's facts.
import { describe, expect, it } from 'vitest'
import type { OccupancyItem } from '../../../occupancy/shared/occupancy'
import type { PlacedFacts } from '../../server/warning-facts'
import { preferMet, warningKey, warningsIn } from '../../server/warnings'
import type { SpaceContext } from '../../server/warnings'

const H = 3_600_000
const M = 60_000
const item = (id: string, kind: string, from: number, to: number, over: Partial<OccupancyItem> = {}): OccupancyItem =>
  ({ kind, module: 'core', from: from * H, to: to * H, day: '2027-01-12', lastDay: '2027-01-12', yields: false, record: { type: kind.startsWith('performance') ? 'core.performance' : 'core.closure', id }, label: id, ...over })
const facts = (over: Partial<PlacedFacts> = {}): PlacedFacts => ({ entryId: 'ent', from: 0, to: 0, people: [], getInMs: 0, getOutMs: 0, minutesMs: null, windows: [], needs: [], ...over })
const nobodyBusy = { busy: new Map(), names: new Map(), pencils: new Map() }
const context = (over: Partial<SpaceContext> = {}): SpaceContext => ({
  exclusive: true, turnaroundMs: 0, changeoverMs: 0, features: new Set(), placed: new Map([['mine', facts()]]), acknowledged: new Map(), elsewhere: nobodyBusy, ...over,
})
const kinds = (list: { kind: string, with: { id: string }, hard: boolean }[] | undefined) => (list ?? []).map(w => [w.with.id, w.kind, w.hard])

describe('warningsIn', () => {
  it('finds a space taken, a turnaround too short, a closure, a holiday, a booking it bumps and one that does not yield', () => {
    const items = [
      item('mine', 'performance-draft', 10, 12),
      item('other', 'performance-scheduled', 11, 13),
      item('soon', 'performance-draft', 12.25, 14),
      item('shut', 'closure', 9, 10.5),
      item('bank', 'public-holiday', 0, 24, { yields: true }),
      item('room', 'room-booking', 11, 11.5, { module: 'spaces', yields: true, record: { type: 'spaces.booking', id: 'room' } }),
      item('hold', 'rehearsal', 11.5, 12, { module: 'rehearsals', record: { type: 'rehearsals.call', id: 'hold' } }),
    ]
    expect(kinds(warningsIn(items, context({ turnaroundMs: 30 * M })).get('mine'))).toEqual([
      ['other', 'space-taken', true],
      ['soon', 'turnaround', true],
      ['shut', 'closed', true],
      ['bank', 'closed-note', false],
      ['room', 'bumps', false],
      ['hold', 'room-in-use', true],
    ])
  })

  it('lets performances share a space that is not exclusive, and leaves clear time alone', () => {
    const items = [item('mine', 'performance-draft', 10, 12), item('other', 'performance-scheduled', 11, 13), item('later', 'closure', 14, 15)]
    expect(warningsIn(items, context({ exclusive: false })).get('mine')).toEqual([])
    expect(warningsIn(items, context({ placed: new Map() })).size).toBe(0)
  })

  it('warns of a changeover shorter than the space\'s, or than one show\'s get-out and the next one\'s get-in (W4)', () => {
    const items = [item('mine', 'performance-draft', 10, 12), item('next', 'performance-draft', 12.75, 14)]
    expect(kinds(warningsIn(items, context({ changeoverMs: 60 * M })).get('mine'))).toEqual([['next', 'changeover', false]])
    expect(warningsIn(items, context({ changeoverMs: 30 * M })).get('mine')).toEqual([])
    const placed = new Map([['mine', facts({ getOutMs: 30 * M })], ['next', facts({ entryId: 'two', getInMs: 30 * M })]])
    expect(kinds(warningsIn(items, context({ placed })).get('mine'))).toEqual([['next', 'changeover', false]])
  })

  it('warns outside every can window or inside a cannot, widened by get-in and get-out, and ticks a preference met (W6)', () => {
    const items = [item('mine', 'performance-draft', 19, 21)]
    const can = { id: 'w1', kind: 'can' as const, from: 18 * H, to: 22 * H }
    expect(warningsIn(items, context({ placed: new Map([['mine', facts({ windows: [can] })]]) })).get('mine')).toEqual([])
    const tight = new Map([['mine', facts({ getInMs: 90 * M, windows: [can] })]])
    expect(kinds(warningsIn(items, context({ placed: tight })).get('mine'))).toEqual([['ent', 'window', false]])
    const barred = new Map([['mine', facts({ windows: [{ id: 'w2', kind: 'cannot', from: 20 * H, to: 24 * H }] })]])
    expect(kinds(warningsIn(items, context({ placed: barred })).get('mine'))).toEqual([['ent', 'window', false]])
    expect(preferMet(items[0]!, facts({ windows: [{ id: 'w3', kind: 'prefer', from: 18 * H, to: 23 * H }] }))).toBe(true)
    expect(preferMet(items[0]!, facts({ getOutMs: 3 * H, windows: [{ id: 'w3', kind: 'prefer', from: 18 * H, to: 23 * H }] }))).toBe(false)
  })

  it('warns of a required need the space lacks, notes a preferred one, and notes a length off the running time (W8, W10)', () => {
    const items = [item('mine', 'performance-draft', 19, 21)]
    const needs = [{ termId: 'piano', level: 'required' as const, label: 'Piano' }, { termId: 'haze', level: 'preferred' as const, label: 'Haze' }, { termId: 'dark', level: 'required' as const, label: 'Blackout' }]
    const found = warningsIn(items, context({ features: new Set(['dark']), placed: new Map([['mine', facts({ needs, minutesMs: 100 * M })]]) })).get('mine')!
    expect(found.map(w => [w.with.id, w.kind, w.note])).toEqual([['piano', 'need', false], ['haze', 'need-note', true], ['ent', 'length', true]])
    expect(found[0]!.with.label).toBe('Piano')
  })

  it('keys a warning by its kind, the placement and the facts it rests on, and shows an acknowledgement of a soft one (W11)', () => {
    const items = [item('mine', 'performance-draft', 10, 12), item('next', 'performance-draft', 12.5, 14)]
    const first = warningsIn(items, context({ changeoverMs: 60 * M })).get('mine')![0]!
    expect(first.key).toMatch(/^changeover:mine:[0-9a-f]{16}$/)
    expect(first.key).toBe(warningKey('changeover', items[0]!, ['next', 12.5 * H, 14 * H, 60 * M, 0].join(',')))
    const moved = [items[0]!, item('next', 'performance-draft', 12.75, 14)]
    expect(warningsIn(moved, context({ changeoverMs: 60 * M })).get('mine')![0]!.key).not.toBe(first.key)
    const found = warningsIn(items, context({ changeoverMs: 60 * M, acknowledged: new Map([[first.key, { note: 'Agreed with both companies' }]]) })).get('mine')!
    expect(found).toEqual([expect.objectContaining({ kind: 'changeover', key: first.key, acknowledged: { note: 'Agreed with both companies' } })])
  })

  it('warns once for each other commitment of a person on the entry, never for touching times or the entry\'s own pencil (W7, U-04)', () => {
    const items = [item('mine', 'performance-draft', 19, 21)]
    const mine = facts({ from: 19 * H, to: 21 * H, people: ['acc_sam'], getInMs: 30 * M })
    const placed = new Map([['mine', mine], ['away', facts({ entryId: 'two', from: 17 * H, to: 18.75 * H, people: ['acc_sam'] })], ['after', facts({ entryId: 'three', from: 21 * H, to: 22 * H, people: ['acc_sam'] })]])
    const row = (id: string, type: string, from: number, to: number, labelKey: string) => ({ accountId: 'acc_sam', kind: 'k', from: from * H, to: to * H, firm: true, labelKey, record: { type, id }, source: 'x' })
    const busy = new Map([['acc_sam', [row('call', 'rehearsals.call', 20, 22, 'rehearsals.person-busy.call'), row('own', 'programme-planning.pencil', 19, 21, 'p'), row('mine', 'core.performance', 19, 21, 'core.person-busy.performance')]]])
    const found = warningsIn(items, context({ placed, elsewhere: { busy, names: new Map([['acc_sam', 'Sam']]), pencils: new Map([['own', 'ent']]) } })).get('mine')!
    expect(found.map(w => [w.kind, w.with.label, w.elsewhere?.labelKey, w.hard])).toEqual([
      ['two-places', 'Sam', 'programme-planning.person-busy.placement', false],
      ['two-places', 'Sam', 'rehearsals.person-busy.call', false],
    ])
  })
})
