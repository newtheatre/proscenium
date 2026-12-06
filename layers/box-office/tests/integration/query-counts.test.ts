// What the busiest box office screens cost in D1: the statements a request sends stay the same as
// its rows grow, and what it reads does not grow with other performances' orders.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { inContext, person } from '../../../../tests/integration/helpers'
import { tally } from '../../../../tests/integration/queries'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const staff = person(['box-office.order.view', 'box-office.ticket.admit'])
let guests = 0

async function free(capacity: number, day: number): Promise<House> {
  const h = await house(capacity, { startsAt: Date.UTC(2027, 0, day, 19, 30) })
  expect((await req('POST', `/api/box-office/productions/${h.productionId}/prices`, { prices: [{ bandId: h.bandId, ticketTypeId: h.fullId, amountMinor: 0 }] })).status).toBe(200)
  return h
}

async function sell(h: House, orders: number): Promise<void> {
  for (let i = 0; i < orders; i++) {
    const made = await buy(h, 2)
    if (!made.ok) throw new Error(made.code)
    const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/checkout`, { expectedTotalMinor: 0, email: `counted${++guests}@example.org` }, null, { 'x-basket-token': made.basket.token })
    expect(done.body.state, JSON.stringify(done.body)).toBe('confirmed')
  }
}

async function measured(path: string) {
  resetRateLimits()
  const { result, tally: counted } = await tally(() => req('GET', path, undefined, staff))
  expect(result.status, JSON.stringify(result.body)).toBe(200)
  return { body: result.body, statements: counted.statements, rowsRead: counted.rowsRead }
}

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'box-office.reservations.confirm-email', false, { reason: 'test', confirm: true })
    await unit.commit()
  })
})

describe('the door list', () => {
  it('sends the same statements for two orders as for six, and reads nothing of another performance\'s orders', async () => {
    const tonight = await free(40, 3)
    await sell(tonight, 2)
    const two = await measured(`/api/box-office/performances/${tonight.performanceId}/door`)
    expect(two.body.rows).toHaveLength(2)
    await sell(tonight, 4)
    const six = await measured(`/api/box-office/performances/${tonight.performanceId}/door`)
    expect(six.body.rows).toHaveLength(6)
    expect(six.body.rows.every((r: { buyer: string | null }) => typeof r.buyer === 'string')).toBe(true)
    expect(six.statements).toBe(two.statements)
    // Each further order costs a few index reads, not a pass over every ticket of the night.
    expect((six.rowsRead - two.rowsRead) / 4).toBeLessThan(60)

    const elsewhere = await free(40, 4)
    await sell(elsewhere, 6)
    const some = await measured(`/api/box-office/performances/${tonight.performanceId}/door`)
    await sell(elsewhere, 12)
    const more = await measured(`/api/box-office/performances/${tonight.performanceId}/door`)
    expect(more.body.rows).toHaveLength(6)
    expect(more.rowsRead).toBe(some.rowsRead)
  })
})
