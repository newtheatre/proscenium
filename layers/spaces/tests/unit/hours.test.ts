// A bookable's opening hours as the editor holds them and as the route stores them.
import { describe, expect, it } from 'vitest'
import { copyDay, hoursOf, sameHours, weekOf } from '../../shared/hours'

const stored = [{ weekday: 1, opensAt: '09:00', closesAt: '24:00' }, { weekday: 3, opensAt: '10:00', closesAt: '12:00' }, { weekday: 3, opensAt: '14:00', closesAt: '17:00' }]

describe('weekOf and hoursOf', () => {
  it('hold every weekday, show midnight as 00:00 and store it as 24:00', () => {
    const week = weekOf(stored)
    expect(Object.keys(week)).toHaveLength(7)
    expect(week[1]).toEqual([{ opensAt: '09:00', closesAt: '00:00' }])
    expect(week[3]).toHaveLength(2)
    expect(week[7]).toEqual([])
    expect(sameHours(hoursOf(week), stored)).toBe(true)
  })
})

describe('sameHours', () => {
  it('ignores order but not a changed time', () => {
    expect(sameHours([...stored].reverse(), stored)).toBe(true)
    expect(sameHours([{ ...stored[0]!, opensAt: '08:00' }, ...stored.slice(1)], stored)).toBe(false)
  })
})

describe('copyDay', () => {
  it('copies one day to the others named, leaving the rest and the original alone', () => {
    const week = weekOf(stored)
    const next = copyDay(week, 3, [1, 2, 3, 4, 5])
    expect(next[5]).toEqual(week[3])
    expect(next[5]).not.toBe(week[3])
    expect(next[6]).toEqual([])
    expect(week[5]).toEqual([])
  })
})
