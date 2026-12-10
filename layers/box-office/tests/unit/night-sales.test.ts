// UI-48: the seats a night has sold and what it still needs, as its set-up and the performance page's
// Tickets tab show them.
import { describe, expect, it } from 'vitest'
import { nightChecks, runSetUpUrl, seatsTaken } from '../../app/utils/saleState'

describe('seatsTaken', () => {
  it('adds up every section\'s seats and what is taken of them', () => {
    expect(seatsTaken([{ capacity: 100, claimed: 90 }, { capacity: 20, claimed: 4 }])).toEqual({ taken: 94, capacity: 120 })
  })
  it('is nothing of nothing before any section has seats', () => {
    expect(seatsTaken([])).toEqual({ taken: 0, capacity: 0 })
  })
})

describe('nightChecks', () => {
  it('words each check and says where a missing one is put right', () => {
    const run = runSetUpUrl('prod 1')
    expect(run).toBe('/console/box-office/performances/run/prod%201')
    expect(nightChecks([{ code: 'scheduled', done: true }, { code: 'prices', done: false }, { code: 'payment', done: false }], run, key => `[${key}]`)).toEqual([
      { id: 'scheduled', done: true, sentence: '[box-office.setup.check.scheduled]', link: undefined },
      { id: 'prices', done: false, sentence: '[box-office.setup.check.prices]', link: run },
      { id: 'payment', done: false, sentence: '[box-office.setup.check.payment]', link: '/admin/modules/payments/providers' },
    ])
  })
})
