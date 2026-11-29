// W1 to W5: what stands in a placement's way, worked out from the space's occupancy alone.
import { describe, expect, it } from 'vitest'
import type { OccupancyItem } from '../../../occupancy/shared/occupancy'
import { warningsIn } from '../../server/warnings'

const H = 3_600_000
const item = (id: string, kind: string, from: number, to: number, over: Partial<OccupancyItem> = {}): OccupancyItem =>
  ({ kind, module: 'core', from: from * H, to: to * H, day: '2027-01-12', lastDay: '2027-01-12', yields: false, record: { type: kind.startsWith('performance') ? 'core.performance' : 'core.closure', id }, label: id, ...over })

describe('warningsIn', () => {
  const placed = new Set(['mine'])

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
    const found = warningsIn(items, placed, true, 30 * 60_000).get('mine')!
    expect(found.map(w => [w.with.id, w.kind, w.hard])).toEqual([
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
    expect(warningsIn(items, placed, false, 0).get('mine')).toEqual([])
    expect(warningsIn(items, new Set(), true, 0).size).toBe(0)
  })
})
