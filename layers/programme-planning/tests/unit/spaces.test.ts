// Rule W4: a space's changeover falls back to the setting and is raised to core's turnaround.
import { describe, expect, it } from 'vitest'
import { changeoverMinutes } from '../../shared/spaces'

describe('changeover (W4)', () => {
  it('takes the space\'s own, else the setting\'s, never below the turnaround', () => {
    expect(changeoverMinutes(10, 30, 0)).toBe(10)
    expect(changeoverMinutes(null, 30, 0)).toBe(30)
    expect(changeoverMinutes(10, 30, 45)).toBe(45)
    expect(changeoverMinutes(0, 30, 0)).toBe(0)
  })
})
