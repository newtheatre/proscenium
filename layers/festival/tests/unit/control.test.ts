// AT-1 and AT-4: a control tile's state from inside and capacity, and when figures are too old.
import { describe, expect, it } from 'vitest'
import { isStale, nowAndNextOf, tileState } from '../../shared/control'

describe('tileState (AT-1)', () => {
  it('is ok under the warning share, amber at it, red at capacity, unknown without a count or capacity', () => {
    expect(tileState(71, 80, 90)).toBe('ok')
    expect(tileState(72, 80, 90)).toBe('warn')
    expect(tileState(80, 80, 90)).toBe('full')
    expect(tileState(95, 80, 90)).toBe('full')
    expect(tileState(null, 80, 90)).toBe('unknown')
    expect(tileState(10, null, 90)).toBe('unknown')
    expect(tileState(0, 0, 90)).toBe('unknown')
  })
})

describe('isStale (AT-4)', () => {
  it('flags figures older than twice the refresh', () => {
    expect(isStale(0, 60_000, 30_000)).toBe(false)
    expect(isStale(0, 60_001, 30_000)).toBe(true)
  })
})

describe('nowAndNextOf', () => {
  const item = (id: string, startsAt: number, endsAt: number, doorsAt: number | null = null) => ({ id, title: id, startsAt, endsAt, doorsAt, dropIn: false })
  it('gives what is on at an instant and the first to start after it', () => {
    const items = [item('c', 300, 400), item('a', 0, 100), item('b', 50, 200)]
    expect(nowAndNextOf(items, 60)).toEqual({ now: [items[1], items[2]], next: items[0] })
    expect(nowAndNextOf(items, 100)).toEqual({ now: [items[2]], next: items[0] })
    expect(nowAndNextOf(items, 500)).toEqual({ now: [], next: null })
  })

  it('counts a timed performance as on from its doors, as the public timetable does (TT-5, AT-1)', () => {
    const items = [item('show', 100, 200, 70), item('late', 300, 400, 270)]
    expect(nowAndNextOf(items, 80)).toEqual({ now: [items[0]], next: items[1] })
    expect(nowAndNextOf(items, 280)).toEqual({ now: [items[1]], next: null })
    const dropIn = { ...item('open', 100, 200, 70), dropIn: true }
    expect(nowAndNextOf([dropIn], 80)).toEqual({ now: [], next: dropIn })
  })
})
