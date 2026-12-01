// More time on a basket (BO-24; test plan, hold-extends-once-only): in the last minute the buyer may
// add baskets.extend-by to the hold and to every claim in it, in one batch, once; at nought none is given.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, nowMs, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { buy, house, NOV_16, ready, req } from './stage'

const MINUTE = 60_000

async function set(key: string, value: unknown): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
    await unit.commit()
  })
}

async function basket(quantity = 2) {
  const h = await house(4)
  const made = await buy(h, quantity)
  if (!made.ok) throw new Error(made.code)
  return made.basket
}

const extend = (b: { orderId: string, token: string }) => req('POST', `/api/box-office/baskets/${b.orderId}/extend`, {}, null, { 'x-basket-token': b.token })
const view = (b: { orderId: string, token: string }) => req('GET', `/api/box-office/baskets/${b.orderId}`, undefined, null, { 'x-basket-token': b.token })
const claimEnds = async (orderId: string) => (await rows<{ expires_at: number }>("SELECT c.expires_at FROM box_office_claims c JOIN box_office_holds h ON h.id = c.hold_id WHERE h.order_id = ? AND c.state = 'held'", orderId)).map(r => r.expires_at)

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
})
beforeEach(() => resetRateLimits())

describe('more time on a basket', () => {
  it('is offered only in the last minute, moves the basket and every claim once, and not again', async () => {
    const b = await basket(2)
    expect((await view(b)).body.extendBy).toBe(300)
    // Nine minutes left is too soon.
    expect((await extend(b)).body.code).toBe('box-office.basket.not-yet')
    advanceClock(9.5 * MINUTE)
    const done = await extend(b)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body.expiresAt).toBe(b.expiresAt + 5 * MINUTE)
    expect(await claimEnds(b.orderId)).toEqual([b.expiresAt + 5 * MINUTE, b.expiresAt + 5 * MINUTE])
    expect((await rows<{ extended_at: number }>('SELECT extended_at FROM box_office_orders WHERE id = ?', b.orderId))[0]!.extended_at).toBe(nowMs())
    expect((await view(b)).body).toMatchObject({ extendBy: null, expiresAt: b.expiresAt + 5 * MINUTE })
    // Past the first end the seats are still held, and a second extension is refused.
    advanceClock(4.5 * MINUTE)
    expect((await view(b)).body.state).toBe('basket')
    expect((await extend(b)).body.code).toBe('box-office.basket.no-more-time')
  })

  it('is refused once the basket has run out, and for a wrong token', async () => {
    const b = await basket(1)
    expect((await extend({ orderId: b.orderId, token: 'not-the-token-at-all' })).status).toBe(404)
    advanceClock(11 * MINUTE)
    expect((await extend(b)).body.code).toBe('box-office.basket.expired')
  })

  it('is not offered with the setting at nought', async () => {
    await set('box-office.baskets.extend-by', 0)
    const b = await basket(1)
    expect((await view(b)).body.extendBy).toBeNull()
    advanceClock(9.5 * MINUTE)
    expect((await extend(b)).body.code).toBe('box-office.basket.no-more-time')
    await set('box-office.baskets.extend-by', 300)
  })
})
