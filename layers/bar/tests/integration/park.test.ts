// Parking a bar sale and recalling it (BAR-15; T-I10): a parked sale keeps its lines under a label or
// a number, anyone selling at the outlet may recall it, once, and closing the opening voids it.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import parkPost from '../../server/api/bar/sales/park.post'
import parkedGet from '../../server/api/bar/sales/parked.get'
import recallPost from '../../server/api/bar/sales/[id]/recall.post'
import closePost from '../../server/api/bar/openings/[id]/close.post'
import openTabPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 21, 30) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/bar/sales/park': parkPost,
  'GET /api/bar/sales/parked': parkedGet,
  'POST /api/bar/sales/:id/recall': recallPost,
  'POST /api/bar/openings/:id/close': closePost,
  'POST /api/bar/tabs': openTabPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
})
const first = person(['payments.session.open', 'bar.sale.sell', 'bar.sale.discount', 'bar.opening.manage', 'bar.tab.open'], { reassertedAt: NOW })
const second = person(['payments.session.open', 'bar.sale.sell'], { reassertedAt: NOW })
const onlooker = person(['payments.session.open'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function post(path: string, body: unknown, actor: Actor = first) {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
async function parked(outlet: string, actor: Actor = second) {
  const response = await call(handle, 'GET', `/api/bar/sales/parked?outlet=${outlet}`, { actor })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', other: '', beer: '', crisps: '', table: '', reason: '' }
const basket = (outletId: string, lines: Record<string, unknown>[], expectedTotalMinor: number, clientKey = newId('key')) => ({ outletId, clientKey, lines, expectedTotalMinor })

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  for (const who of [first, second]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  await commit(async (unit) => {
    const v = unit.view()
    const category = addCategory(v, { name: 'Park drinks' })
    s.beer = (await addProduct(v, { categoryId: category, name: 'Park bitter' }, { amountMinor: 450 }, first.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId: category, name: 'Park crisps' }, { amountMinor: 120 }, first.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Park outlet', kind: 'bar' })
    s.other = addOutlet(v, { name: 'Park closing outlet', kind: 'bar' })
  })
  await inContext(() => ensureVocabularies())
  s.table = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.park-label' AND slug = 'table-2'"))[0]!.id
  s.reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.discount-reason' AND slug = 'complaint'"))[0]!.id
})

describe('parking a bar sale (T-I10)', () => {
  const key = newId('key')
  let saleId = ''

  it('keeps its lines, discount included, under a label', async () => {
    const lines = [{ variantId: s.beer, quantity: 2, discount: { amountMinor: 50, reasonTermId: s.reason } }, { variantId: s.crisps, quantity: 1 }]
    const made = await post('/api/bar/sales/park', { basket: basket(s.outlet, lines, 970, key), label: { termId: s.table } })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    saleId = made.body.saleId
    expect(await rows('SELECT state, park_label_term, park_number, parked_at, total_minor, channel FROM bar_sales WHERE id = ?', saleId)).toEqual([{ state: 'open', park_label_term: s.table, park_number: null, parked_at: NOW, total_minor: 970, channel: 'till' }])
    const list = await parked(s.outlet)
    expect(list.body.sales).toEqual([expect.objectContaining({ id: saleId, label: 'Table 2', number: null, totalMinor: 970 })])
    expect(list.body.sales[0].basket).toMatchObject({ outletId: s.outlet, clientKey: key, lines: expect.arrayContaining([{ variantId: s.beer, quantity: 2, discount: { amountMinor: 50, reasonTermId: s.reason } }, { variantId: s.crisps, quantity: 1 }]) })
  })

  it('numbers the opening\'s parked sales when no label is chosen', async () => {
    const one = await post('/api/bar/sales/park', { basket: basket(s.outlet, [{ variantId: s.crisps, quantity: 1 }], 120), label: { numbered: true } })
    const two = await post('/api/bar/sales/park', { basket: basket(s.outlet, [{ variantId: s.crisps, quantity: 2 }], 240), label: { numbered: true } })
    expect(await rows('SELECT park_number FROM bar_sales WHERE id IN (?, ?) ORDER BY park_number', one.body.saleId, two.body.saleId)).toEqual([{ park_number: 1 }, { park_number: 2 }])
  })

  it('cannot be paid for until it is recalled', async () => {
    const paid = await post('/api/payments/till/sale', { panels: [{ basket: 'bar', input: basket(s.outlet, [{ variantId: s.crisps, quantity: 1 }], 120, key) }] })
    expect(paid.body.code).toBe('bar.sale.parked')
  })

  it('cannot be charged to a tab until it is recalled', async () => {
    const tab = await post('/api/bar/tabs', { outletId: s.outlet, name: 'Park tab' })
    expect(tab.status, JSON.stringify(tab.body)).toBe(200)
    const charged = await post(`/api/bar/tabs/${tab.body.id}/charge`, basket(s.outlet, [{ variantId: s.crisps, quantity: 1 }], 120, key))
    expect(charged.body.code).toBe('bar.sale.parked')
    expect(await rows('SELECT total_minor FROM bar_tabs WHERE id = ?', tab.body.id)).toEqual([{ total_minor: 0 }])
  })

  it('is recalled once, by anyone selling at the outlet, and then paid for as the same sale', async () => {
    expect((await post(`/api/bar/sales/${saleId}/recall`, {}, onlooker)).status).toBe(403)
    const recalled = await post(`/api/bar/sales/${saleId}/recall`, {}, second)
    expect(recalled.status, JSON.stringify(recalled.body)).toBe(200)
    expect(recalled.body.basket.clientKey).toBe(key)
    expect((await post(`/api/bar/sales/${saleId}/recall`, {}, first)).body.code).toBe('bar.sale.not-parked')
    expect((await parked(s.outlet)).body.sales.map((p: { id: string }) => p.id)).not.toContain(saleId)
    const paid = await post('/api/payments/till/sale', { panels: [{ basket: 'bar', input: { ...recalled.body.basket, expectedTotalMinor: 970 } }] }, second)
    expect(paid.status, JSON.stringify(paid.body)).toBe(200)
    expect(await rows('SELECT state, parked_at FROM bar_sales WHERE client_key = ?', key)).toEqual([{ state: 'awaiting_payment', parked_at: null }])
  })

  it('is voided when the opening closes', async () => {
    const made = await post('/api/bar/sales/park', { basket: basket(s.other, [{ variantId: s.crisps, quantity: 1 }], 120), label: { numbered: true } })
    const [opening] = await rows<{ opening_id: string }>('SELECT opening_id FROM bar_sales WHERE id = ?', made.body.saleId)
    expect((await post(`/api/bar/openings/${opening!.opening_id}/close`, {})).status).toBe(200)
    expect(await rows('SELECT state FROM bar_sales WHERE id = ?', made.body.saleId)).toEqual([{ state: 'void' }])
  })
})
