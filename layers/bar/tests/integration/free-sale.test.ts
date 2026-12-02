// A sale that totals zero (BAR-20; T-I15): tap water is completed with no payment and no posting,
// and its stock still moves; a basket that costs something is paid for, never completed free.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor } from '#kit'
import { openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import freePost from '../../server/api/bar/sales/free.post'
import itemPost from '../../server/api/bar/stock/items/index.post'
import locationPost from '../../server/api/bar/stock/locations/index.post'
import recipePost from '../../server/api/bar/variants/[id]/recipe.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 20) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/bar/sales/free': freePost,
  'POST /api/bar/stock/items': itemPost,
  'POST /api/bar/stock/locations': locationPost,
  'POST /api/bar/variants/:id/recipe': recipePost,
})
const seller = person(['payments.session.open', 'bar.sale.sell'], { reassertedAt: NOW })
const manager = person(['bar.stock.manage', 'bar.product.manage', 'bar.sale.sell'], { reassertedAt: NOW })
const onlooker = person(['payments.session.open'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function post(path: string, body: unknown, actor: Actor = seller) {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', location: '', cup: '', water: '', crisps: '' }
const basket = (lines: [string, number][], expectedTotalMinor: number, clientKey = newId('key')) =>
  ({ outletId: s.outlet, clientKey, lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor })

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  s.location = (await post('/api/bar/stock/locations', { name: 'Free bar' }, manager)).body.locationId
  s.cup = (await post('/api/bar/stock/items', { name: 'Free paper cup', baseUnit: 'each', packSize: 50, packName: 'sleeve', countUnitSize: 1 }, manager)).body.stockItemId
  await commit(async (unit) => {
    const v = unit.view()
    const category = addCategory(v, { name: 'Free soft' })
    s.water = (await addProduct(v, { categoryId: category, name: 'Free tap water' }, { amountMinor: 0 }, manager.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId: category, name: 'Free crisps' }, { amountMinor: 120 }, manager.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Free outlet', kind: 'bar', stockLocationId: s.location })
  })
  expect((await post(`/api/bar/variants/${s.water}/recipe`, { lines: [{ stockItemId: s.cup, quantity: 1 }] }, manager)).status).toBe(200)
})

describe('a sale that totals zero (T-I15)', () => {
  it('is completed with no payment and no posting, and its stock moves', async () => {
    const made = await post('/api/bar/sales/free', basket([[s.water, 2]], 0))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await rows('SELECT state, total_minor, intent_id, part_id, paid_at, channel FROM bar_sales WHERE id = ?', made.body.saleId)).toEqual([{ state: 'paid', total_minor: 0, intent_id: null, part_id: null, paid_at: NOW, channel: 'till' }])
    expect(await rows('SELECT count(*) AS n FROM payments_intents WHERE id IN (SELECT intent_id FROM payments_intent_parts WHERE owner_record = ?)', made.body.saleId)).toEqual([{ n: 0 }])
    expect(await rows('SELECT quantity FROM bar_stock_movements WHERE stock_item_id = ? AND location_id = ?', s.cup, s.location)).toEqual([{ quantity: -2 }])
    expect(await rows("SELECT count(*) AS n FROM core_events WHERE name = 'bar.sale.paid' AND payload LIKE ?", `%${made.body.saleId}%`)).toEqual([{ n: 1 }])
  })

  it('is refused through the payment, which says to complete it instead', async () => {
    const paid = await post('/api/payments/till/sale', { panels: [{ basket: 'bar', input: basket([[s.water, 1]], 0) }] })
    expect(paid.body).toMatchObject({ code: 'bar.sale.zero', remedy: 'Complete it with nothing to pay.' })
  })

  it('refuses a basket that costs something, and a person who may not sell', async () => {
    expect((await post('/api/bar/sales/free', basket([[s.water, 1], [s.crisps, 1]], 120))).body.code).toBe('bar.sale.not-free')
    expect((await post('/api/bar/sales/free', basket([[s.water, 1]], 0), onlooker)).status).toBe(403)
  })

  it('makes one sale when the same basket is sent twice', async () => {
    const key = newId('key')
    expect((await post('/api/bar/sales/free', basket([[s.water, 1]], 0, key))).status).toBe(200)
    expect((await post('/api/bar/sales/free', basket([[s.water, 1]], 0, key))).body.code).toBe('bar.sale.not-open')
    expect(await rows('SELECT count(*) AS n FROM bar_sales WHERE client_key = ?', key)).toEqual([{ n: 1 }])
  })
})
