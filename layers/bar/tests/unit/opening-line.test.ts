import { describe, expect, it } from 'vitest'
import { barOpeningLine } from '../../app/utils/barOpeningLine'

const words = {
  t: (key: string, values?: Record<string, string | number>) => `${key}${values ? JSON.stringify(values) : ''}`,
  money: (minor: number) => `£${minor / 100}`,
  time: (at: number) => `t${at}`,
}

describe('barOpeningLine', () => {
  it('names the takings and when an open opening began', () => {
    expect(barOpeningLine({ state: 'open', openedAt: 1, closedAt: null, paidMinor: 1200, sales: 3 }, words))
      .toBe('bar.screens.openings.takings{"amount":"£12","count":3} · bar.screens.openings.since{"time":"t1"}')
  })
  it('says when a closed opening closed', () => {
    expect(barOpeningLine({ state: 'closed', openedAt: 1, closedAt: 9, paidMinor: 0, sales: 0 }, words))
      .toBe('bar.screens.openings.takings{"amount":"£0","count":0} · bar.screens.openings.closed-at{"time":"t9"}')
  })
})
