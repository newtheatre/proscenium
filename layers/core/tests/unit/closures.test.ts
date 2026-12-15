// The programme calendar marks a performance that falls on a day closed to performances (C-13).
import { describe, expect, it } from 'vitest'
import { onClosedDay, type ClosureSpan, type PlacedPerformance } from '../../app/utils/closures'

const at = (day: number, hour: number) => Date.UTC(2026, 11, day, hour)
const cabaret: PlacedPerformance = { venueId: 'ven_1', spaceId: 'spc_1', operatingDay: '2026-12-25', startsAt: at(25, 19), endsAt: at(25, 21), state: 'scheduled' }
const christmas: ClosureSpan = { venueId: null, spaceId: null, allDay: true, blocksPerformances: true, startsAt: at(25, 0), endsAt: at(26, 0), firstDay: '2026-12-25', lastDay: '2026-12-26' }

describe('onClosedDay', () => {
  it('marks a performance on a day the whole theatre is closed', () => {
    expect(onClosedDay(cabaret, [christmas])).toBe(true)
    expect(onClosedDay({ ...cabaret, operatingDay: '2026-12-24' }, [christmas])).toBe(false)
  })
  it('leaves a closure that does not block performances, and a cancelled performance, unmarked', () => {
    expect(onClosedDay(cabaret, [{ ...christmas, blocksPerformances: false }])).toBe(false)
    expect(onClosedDay({ ...cabaret, state: 'cancelled' }, [christmas])).toBe(false)
  })
  it('reaches only the venue or space a closure names', () => {
    expect(onClosedDay(cabaret, [{ ...christmas, venueId: 'ven_1' }])).toBe(true)
    expect(onClosedDay(cabaret, [{ ...christmas, venueId: 'ven_2' }])).toBe(false)
    expect(onClosedDay(cabaret, [{ ...christmas, venueId: 'ven_1', spaceId: 'spc_2' }])).toBe(false)
    expect(onClosedDay(cabaret, [{ ...christmas, venueId: 'ven_1', spaceId: 'spc_1' }])).toBe(true)
  })
  it('compares times for a closure of part of a day', () => {
    const morning = { ...christmas, allDay: false, startsAt: at(25, 8), endsAt: at(25, 12) }
    expect(onClosedDay(cabaret, [morning])).toBe(false)
    expect(onClosedDay(cabaret, [{ ...morning, endsAt: at(25, 20) }])).toBe(true)
  })
})
