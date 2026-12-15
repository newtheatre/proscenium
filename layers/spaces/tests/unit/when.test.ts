// A booking's times as the form holds them and as the instants the routes take.
import { describe, expect, it } from 'vitest'
import { clockOf, spanOf, timeOf } from '../../shared/when'

const HOUR = 3_600_000

describe('spanOf', () => {
  it('reads the times in the theatre\'s zone', () => {
    const span = spanOf('2027-07-01', '19:00', '21:30', 'Europe/London')
    expect(span).toEqual({ startsAt: Date.UTC(2027, 6, 1, 18), endsAt: Date.UTC(2027, 6, 1, 20, 30) })
  })

  it('takes an end at or before the start as past midnight', () => {
    const span = spanOf('2027-01-15', '22:00', '01:00', 'Europe/London')!
    expect(span.endsAt - span.startsAt).toBe(3 * HOUR)
    expect(spanOf('2027-01-15', '10:00', '10:00', 'Europe/London')!.endsAt - Date.UTC(2027, 0, 15, 10)).toBe(24 * HOUR)
  })

  it('gives nothing until the day and both times are there, or for one it cannot read', () => {
    expect(spanOf('', '10:00', '11:00', 'Europe/London')).toBeNull()
    expect(spanOf('2027-01-15', '', '11:00', 'Europe/London')).toBeNull()
    expect(spanOf('not a day', '10:00', '11:00', 'Europe/London')).toBeNull()
  })
})

describe('timeOf and clockOf', () => {
  it('turn "19:30" into a time box\'s value and back', () => {
    expect(clockOf(timeOf('19:30'))).toBe('19:30')
    expect(timeOf('')).toBeUndefined()
    expect(timeOf('late')).toBeUndefined()
    expect(clockOf(undefined)).toBe('')
  })
})
