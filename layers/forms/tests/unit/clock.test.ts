// A date and time answer read on the theatre's clock, whatever the zone of the server or the device.
import { describe, expect, it } from 'vitest'
import { formsClockInstant } from '../../app/utils/forms-clock'

describe('a date and time answer', () => {
  it('names the instant on the theatre clock in summer and winter', () => {
    expect(formsClockInstant('2027-07-01T19:30', 'Europe/London')).toBe(Date.UTC(2027, 6, 1, 18, 30))
    expect(formsClockInstant('2027-12-01T19:30', 'Europe/London')).toBe(Date.UTC(2027, 11, 1, 19, 30))
  })
  it('is null for anything that is not a date and time', () => {
    expect(formsClockInstant('not a time', 'Europe/London')).toBeNull()
    expect(formsClockInstant('', 'Europe/London')).toBeNull()
  })
})
