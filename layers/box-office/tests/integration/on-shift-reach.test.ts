// Tonight's shift reaches tonight's bookings (0009): with box-office.order.view mapped to Front of
// house's on-shift fact, a steward opens and finds bookings for the performance they work, and the
// searches keep to it. A grant reaches every booking, as before.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { setAccessProvider } from '#kit/access'
import { call, inContext, keptOff, person, server, testAccess } from '../../../../tests/integration/helpers'
import { duty, req as foh, ready as fohReady, shift, shiftRow } from '../../../front-of-house/tests/integration/stage'
import searchGet from '../../server/api/box-office/search.get'
import { buy, house, NOV_16, ready, req, type House } from './stage'

const viewer = person(['box-office.order.view'])
const steward = person(['front-of-house.shift.sign-up'])
const search = server({ 'GET /api/box-office/search': searchGet })

let tonight: House
let elsewhere: House
let ours: { orderId: string, reference: string }
let theirs: { orderId: string, reference: string }
let opensAt: number

async function reserve(h: House, name: string) {
  const made = await buy(h, 1)
  if (!made.ok) throw new Error(made.code)
  const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/reserve`, { expectedTotalMinor: made.basket.totalMinor, email: `${name.toLowerCase().replace(' ', '.')}@example.org`, name }, null, { 'x-basket-token': made.basket.token })
  expect(done.body.state, JSON.stringify(done.body)).toBe('reserved')
  return { orderId: done.body.orderId as string, reference: (await req('GET', `/api/box-office/orders/${done.body.orderId}`, undefined, viewer)).body.reference as string }
}

beforeAll(async () => {
  if (keptOff('front-of-house')) return
  setClock(NOV_16)
  await ready()
  await fohReady()
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'box-office.reservations.confirm-email', false, { reason: 'test', confirm: true })
    await unit.commit()
  })
  tonight = await house(20)
  ours = await reserve(tonight, 'Rosalind Tonight')
  elsewhere = await house(20)
  theirs = await reserve(elsewhere, 'Rosalind Elsewhere')
  const id = await shift(tonight.performanceId, await duty('Steward'))
  expect((await foh('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, steward)).body).toMatchObject({ state: 'confirmed' })
  opensAt = Number((await shiftRow(id)).window_opens_at)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'front-of-house.on-shift': ['box-office.order.view', 'box-office.ticket.admit'] }) })
})

afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('a booking, opened by someone on shift', () => {
  it.skipIf(keptOff('front-of-house'))('opens one for the performance being worked, only while the shift is on', async () => {
    setClock(opensAt - 1)
    expect((await req('GET', `/api/box-office/orders/${ours.orderId}`, undefined, steward)).status).toBe(403)
    setClock(opensAt)
    expect((await req('GET', `/api/box-office/orders/${ours.orderId}`, undefined, steward)).status).toBe(200)
    expect((await req('GET', `/api/box-office/orders/${theirs.orderId}`, undefined, steward)).status).toBe(403)
  })
})

describe('the door, for someone on shift (BO-44)', () => {
  it.skipIf(keptOff('front-of-house'))('admits to the performance being worked and to no other', async () => {
    setClock(opensAt)
    const scan = (h: House) => req('POST', `/api/box-office/performances/${h.performanceId}/scan`, { code: 'not-a-ticket' }, steward)
    expect((await scan(tonight)).status).toBe(200)
    expect((await scan(elsewhere)).status).toBe(403)
  })
})

describe('the searches, by someone on shift', () => {
  it.skipIf(keptOff('front-of-house'))('lists only the bookings for the performance being worked', async () => {
    setClock(opensAt)
    const ids = (await req('GET', '/api/box-office/orders?view=all', undefined, steward)).body.rows.map((r: { id: string }) => r.id)
    expect(ids).toContain(ours.orderId)
    expect(ids).not.toContain(theirs.orderId)
    const all = (await req('GET', '/api/box-office/orders?view=all', undefined, viewer)).body.rows.map((r: { id: string }) => r.id)
    expect(all).toEqual(expect.arrayContaining([ours.orderId, theirs.orderId]))
  })

  it.skipIf(keptOff('front-of-house'))('finds another show\'s booking by its reference neither at the desk nor in the palette', async () => {
    setClock(opensAt)
    const desk = async (q: string, actor = steward) => (await req('GET', `/api/box-office/desk/orders?q=${q}`, undefined, actor)).body.orders.map((o: { orderId: string }) => o.orderId)
    expect(await desk(ours.reference)).toEqual([ours.orderId])
    expect(await desk(theirs.reference)).toEqual([])
    expect(await desk(theirs.reference, viewer)).toEqual([theirs.orderId])
    const palette = async (q: string) => (await (await call(search, 'GET', `/api/box-office/search?q=${q}`, { actor: steward })).json() as { ids: string[] }).ids
    expect(await palette(ours.reference)).toEqual([ours.orderId])
    expect(await palette(theirs.reference)).toEqual([])
  })

  it.skipIf(keptOff('front-of-house'))('finds nothing once the shift is over', async () => {
    setClock(opensAt - 1)
    expect((await req('GET', '/api/box-office/orders?view=all', undefined, steward)).status).toBe(403)
  })
})
