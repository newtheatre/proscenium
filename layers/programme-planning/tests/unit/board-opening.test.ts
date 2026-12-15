// PP-39: the Day view opens where the evening's shows are, not at the plan's first hour.
import { describe, expect, it } from 'vitest'
import { HOUR_PX, openingScroll } from '../../app/utils/boardDrop'

const hours = Array.from({ length: 15 }, (_, i) => `2027-01-12T${String(9 + i).padStart(2, '0')}:00`)

describe('where the Day view opens', () => {
  it('opens just above the first block placed', () => {
    expect(openingScroll([HOUR_PX * 10, HOUR_PX * 8], hours)).toBe(HOUR_PX * 8 - HOUR_PX / 2)
    expect(openingScroll([0], hours)).toBe(0)
  })
  it('opens at five in the evening on a day with nothing placed, or at the top when the day has no such hour', () => {
    expect(openingScroll([], hours)).toBe(HOUR_PX * 8)
    expect(openingScroll([], hours.slice(0, 4))).toBe(0)
  })
})
