// What the busiest box office screens cost in D1: the statements a request sends stay the same as
// its rows grow, and what it reads does not grow with other performances' orders.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { tally } from '../../../../tests/integration/queries'
import mineGet from '../../server/api/box-office/orders/mine.get'
import whatsOn from '../../../public-site/server/api/public-site/productions/index.get'
import showPage from '../../../public-site/server/api/public-site/productions/[slug].get'
import { buy, house, NOV_16, publish, ready, req, type House } from './stage'

const staff = person(['box-office.order.view', 'box-office.ticket.admit', 'box-office.performance.manage'])
const reader = server({ 'GET /api/box-office/orders/mine': mineGet, 'GET /api/public-site/productions': whatsOn, 'GET /api/public-site/productions/:slug': showPage })
let guests = 0

async function free(capacity: number, day: number, of?: House): Promise<House> {
  const h = await house(capacity, { startsAt: Date.UTC(2027, 0, day, 19, 30), of })
  if (of) return h
  expect((await req('POST', `/api/box-office/productions/${h.productionId}/prices`, { prices: [{ bandId: h.bandId, ticketTypeId: h.fullId, amountMinor: 0 }] })).status).toBe(200)
  return h
}

async function sell(h: House, orders: number): Promise<string[]> {
  const ids: string[] = []
  for (let i = 0; i < orders; i++) {
    const made = await buy(h, 2)
    if (!made.ok) throw new Error(made.code)
    const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/checkout`, { expectedTotalMinor: 0, email: `counted${++guests}@example.org` }, null, { 'x-basket-token': made.basket.token })
    expect(done.body.state, JSON.stringify(done.body)).toBe('confirmed')
    ids.push(made.basket.orderId)
  }
  return ids
}

async function measured(path: string, actor: ReturnType<typeof person> | null = staff) {
  resetRateLimits()
  const send = async () => {
    if (!path.startsWith('/api/box-office/orders/mine') && !path.startsWith('/api/public-site/')) return req('GET', path, undefined, actor)
    const response = await call(reader, 'GET', path, { actor: actor ?? undefined })
    return { status: response.status, body: await response.json() as any }
  }
  const { result, tally: counted } = await tally(send)
  expect(result.status, JSON.stringify(result.body)).toBe(200)
  return { body: result.body, statements: counted.statements, rowsRead: counted.rowsRead }
}

const slugOf = async (h: House) => (await rows<{ slug: string }>('SELECT slug FROM core_productions WHERE id = ?', h.productionId))[0]!.slug

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('public-site', true)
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

describe('lists that show one row per order or performance', () => {
  it('My tickets sends the same statements for one booking as for three', async () => {
    const fan = person([])
    const own = async (h: House) => rows('UPDATE box_office_orders SET account_id = ? WHERE id = ?', fan.accountId!, (await sell(h, 1))[0]!)
    await own(await free(10, 10))
    const one = await measured('/api/box-office/orders/mine', fan)
    expect(one.body.upcoming).toHaveLength(1)
    await own(await free(10, 11))
    await own(await free(10, 12))
    const three = await measured('/api/box-office/orders/mine', fan)
    expect(three.body.upcoming).toHaveLength(3)
    expect(three.body.upcoming[2].tickets[0].doorCode).toMatch(/^tkt\./)
    expect(three.statements).toBe(one.statements)
  })

  it('the orders list and the performances list send the same statements however many rows they show', async () => {
    await sell(await free(10, 13), 1)
    const orders = await measured('/api/box-office/orders?view=all')
    const performances = await measured('/api/box-office/performances')
    for (const day of [14, 15, 16]) await sell(await free(10, day), 2)
    const moreOrders = await measured('/api/box-office/orders?view=all')
    const morePerformances = await measured('/api/box-office/performances')
    expect(moreOrders.body.total).toBe(orders.body.total + 6)
    expect(moreOrders.body.rows[0].show).toEqual(expect.stringContaining('Box office show'))
    expect(moreOrders.statements).toBe(orders.statements)
    expect(morePerformances.body.performances.length).toBe(performances.body.performances.length + 3)
    expect(morePerformances.statements).toBe(performances.statements)
  })

  it('what\'s on and a show\'s page send the same statements for one show or date as for three', async () => {
    const first = await free(10, 20)
    expect((await publish(first)).status).toBe(200)
    const slug = await slugOf(first)
    const listing = await measured('/api/public-site/productions', null)
    const page = await measured(`/api/public-site/productions/${slug}`, null)
    await free(10, 21, first)
    await free(10, 22, first)
    for (const day of [23, 24]) expect((await publish(await free(10, day))).status).toBe(200)
    const longer = await measured('/api/public-site/productions', null)
    const fuller = await measured(`/api/public-site/productions/${slug}`, null)
    expect(longer.body.productions.length).toBe(listing.body.productions.length + 2)
    expect(longer.statements).toBe(listing.statements)
    expect(fuller.body.performances.length).toBe(page.body.performances.length + 2)
    expect(fuller.statements).toBe(page.statements)
  })

  it('the sales report sends the same statements however many productions have sold', async () => {
    const reports = person(['box-office.report.view'])
    const first = await free(10, 25)
    await sell(first, 1)
    const before = await measured(`/api/box-office/reports/sales?productionId=${first.productionId}`, reports)
    for (const day of [26, 27, 28]) await sell(await free(10, day), 1)
    const after = await measured(`/api/box-office/reports/sales?productionId=${first.productionId}`, reports)
    expect(after.body.productions.length).toBe(before.body.productions.length + 3)
    expect(after.statements).toBe(before.statements)
  })
})

describe('a free checkout (WSAF finding 15)', () => {
  it('reads the performance, the production and the card companies once each', async () => {
    const h = await free(40, 9)
    const made = await buy(h, 2)
    if (!made.ok) throw new Error(made.code)
    resetRateLimits()
    const { result, tally: counted } = await tally(() => req('POST', `/api/box-office/baskets/${made.basket.orderId}/checkout`, { expectedTotalMinor: 0, email: `counted${++guests}@example.org` }, null, { 'x-basket-token': made.basket.token }))
    expect(result.body.state, JSON.stringify(result.body)).toBe('confirmed')
    const times = (pattern: RegExp) => counted.each.filter(e => pattern.test(e.sql)).length
    expect(times(/SELECT f\.\*, p\.title AS production_title/)).toBe(1)
    expect(times(/FROM core_production_advisories a/)).toBeLessThanOrEqual(1)
    expect(times(/SELECT DISTINCT provider FROM payments_provider_accounts/)).toBeLessThanOrEqual(1)
  })
})
