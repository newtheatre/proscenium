// Settling a bar tab and taking a sale off one (BAR-25; T-I32, T-N12): the till pays a tab whole with
// one payment, which marks every sale on it paid and posts their income once; a payment that does not
// complete opens the tab again; a sale taken off is void with its stock back; a sale paid through a
// tab is refunded against the tab's payment.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, cancelIntent, confirmRefund, openSession, requestRefund } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import tillSummaryPost from '../../../payments/server/api/payments/till/summary.post'
import tabsPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import saleGet from '../../server/api/bar/sales/[reference]/index.get'
import takeOffPost from '../../server/api/bar/sales/[reference]/take-off.post'
import refundPost from '../../server/api/bar/sales/[reference]/refund.post'
import itemPost from '../../server/api/bar/stock/items/index.post'
import locationPost from '../../server/api/bar/stock/locations/index.post'
import recipePost from '../../server/api/bar/variants/[id]/recipe.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { stockUsed } from '../../server/takings'
import { prepareSettle } from '../../server/tab-settling'

const NOW = Date.UTC(2026, 10, 30, 20) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/payments/till/summary': tillSummaryPost,
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'GET /api/bar/sales/:reference': saleGet,
  'POST /api/bar/sales/:reference/take-off': takeOffPost,
  'POST /api/bar/sales/:reference/refund': refundPost,
  'POST /api/bar/stock/items': itemPost,
  'POST /api/bar/stock/locations': locationPost,
  'POST /api/bar/variants/:id/recipe': recipePost,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.tab.open'], { reassertedAt: NOW })
const supervisor = person(['bar.sale.void-any', 'bar.sale.refund', 'payments.session.open'], { reassertedAt: NOW })
const manager = person(['bar.stock.manage', 'bar.product.manage'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST', path: string, body?: unknown, actor = seller) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'POST' ? { 'idempotency-key': newId('req') } : {} })
  return { status: response.status, body: await response.json() as any }
}

const cash = newId('ppa')
const s = { outlet: '', pint: '', crisps: '', location: '', keg: '' }
const basket = (lines: [string, number][], expectedTotalMinor: number) =>
  ({ outletId: s.outlet, clientKey: newId('key'), lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck: 'id_checked' })
const openTab = async (name: string) => (await send('POST', '/api/bar/tabs', { outletId: s.outlet, name })).body.id as string
const charge = (tabId: string, body: unknown) => send('POST', `/api/bar/tabs/${tabId}/charge`, body)
const settle = (tabId: string, expectedTotalMinor: number, actor = seller) =>
  send('POST', '/api/payments/till/sale', { panels: [{ basket: 'bar', input: { outletId: s.outlet, tabId, expectedTotalMinor } }] }, actor)
const tab = async (id: string) => (await rows<{ state: string, total_minor: number, intent_id: string | null, part_id: string | null }>('SELECT state, total_minor, intent_id, part_id FROM bar_tabs WHERE id = ?', id))[0]!
const salesOn = (id: string) => rows<{ state: string }>('SELECT state FROM bar_sales WHERE tab_id = ? ORDER BY id', id)
const income = async () => (await rows<{ total: number | null }>("SELECT sum(e.amount_minor) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = 'bar.income'"))[0]!.total ?? 0
const kegUsed = async (tabId: string) => {
  const opening = (await rows<{ opening_id: string }>('SELECT opening_id FROM bar_tabs WHERE id = ?', tabId))[0]!.opening_id
  return (await inContext(() => stockUsed({ opening }))).find(u => u.stockItemId === s.keg)?.quantity ?? 0
}
const kegLevel = async () => (await rows<{ quantity: number }>('SELECT quantity FROM bar_stock_levels WHERE stock_item_id = ? AND location_id = ?', s.keg, s.location))[0]?.quantity ?? 0
const referenceOf = async (saleId: string) => (await rows<{ reference: string }>('SELECT reference FROM bar_sales WHERE id = ?', saleId))[0]!.reference

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await commit(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit.view())
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit.view())
  })
  s.location = (await send('POST', '/api/bar/stock/locations', { name: 'Settling bar' }, manager)).body.locationId
  s.keg = (await send('POST', '/api/bar/stock/items', { name: 'Settling lager keg', baseUnit: 'ml', packSize: 50000, packName: 'keg', countUnitSize: 50000 }, manager)).body.stockItemId
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Settling drinks' })
    s.pint = (await addProduct(v, { categoryId, name: 'Settling lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId, name: 'Settling crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Settling bar', kind: 'bar', stockLocationId: s.location })
  })
  expect((await send('POST', `/api/bar/variants/${s.pint}/recipe`, { lines: [{ stockItemId: s.keg, quantity: 568 }] }, manager)).status).toBe(200)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  await commit(unit => changeSetting(unit.view(), 'payments.refunds.self-approve-up-to', 1000, { reason: 'test', confirm: true }))
  for (const who of [seller, supervisor]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await commit(unit => ensureSystemAccounts(unit.view(), 'bar'))
  await inContext(() => ensureVocabularies())
})

describe('settling a bar tab (T-I32)', () => {
  let id = ''

  it('shows the tab on the till\'s receipt item by item, adding up to what it owes', async () => {
    id = await openTab('Priya')
    expect((await charge(id, basket([[s.pint, 1], [s.crisps, 1]], 570))).status).toBe(200)
    expect((await charge(id, basket([[s.pint, 1]], 450))).status).toBe(200)
    const answer = await send('POST', '/api/payments/till/summary', { panels: [{ basket: 'bar', input: { outletId: s.outlet, tabId: id, expectedTotalMinor: 1020 } }] })
    expect(answer.status, JSON.stringify(answer.body)).toBe(200)
    expect(answer.body).toMatchObject({ amountMinor: 1020, panels: [{ basket: 'bar' }] })
    expect(answer.body.panels[0].lines).toHaveLength(2)
    expect(answer.body.panels[0].lines).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: '2 × Settling lager, Pint', amountMinor: 900 }),
      expect.objectContaining({ label: 'Settling crisps', amountMinor: 120 }),
    ]))
  })

  it('refuses a total the seller was not shown', async () => {
    const changed = (await settle(id, 900)).body
    expect(changed.code).toBe('bar.tab.total-changed')
    expect(changed.reason).toMatch(/^The tab owes £\d+\.\d\d now, not £9\.00\.$/)
    expect(await tab(id)).toMatchObject({ state: 'open', intent_id: null })
  })

  it('names the total shown when a charge lands between reading the tab and settling it', async () => {
    const raced = await openTab('Raced')
    expect((await charge(raced, basket([[s.crisps, 1]], 120))).status).toBe(200)
    const refused = await inContext(async () => {
      const unit = createUnit()
      await prepareSettle(unit.view(), { outletId: s.outlet, tabId: raced, expectedTotalMinor: 120 })
      expect((await charge(raced, basket([[s.crisps, 1]], 120))).status).toBe(200)
      return await unit.commit().then(() => null, (error: unknown) => error as { code: string, reason: string })
    }, seller)
    expect([refused?.code, refused?.reason]).toEqual(['bar.tab.total-changed', 'The tab no longer owes £1.20: something was added to it or taken off it.'])
    expect(await tab(raced)).toMatchObject({ state: 'open', total_minor: 240, intent_id: null })
  })

  it('takes one payment for the whole tab, and takes no charges while it is being paid (T-N12)', async () => {
    const before = await income()
    const made = await settle(id, 1020)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await tab(id)).toMatchObject({ state: 'settling', intent_id: made.body.intentId })
    expect((await charge(id, basket([[s.crisps, 1]], 120))).body.code).toBe('bar.tab.not-open')
    expect((await settle(id, 1020)).body.code).toBe('bar.tab.not-open')
    expect(await income()).toBe(before)

    expect(await inContext(() => attest({ intentId: made.body.intentId, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
    expect(await tab(id)).toMatchObject({ state: 'settled', total_minor: 1020 })
    expect((await tab(id)).part_id).toBeTruthy()
    expect(await salesOn(id)).toEqual([{ state: 'paid' }, { state: 'paid' }])
    expect(await income()).toBe(before - 1020)
    expect(await rows("SELECT count(*) AS n FROM core_events WHERE name = 'bar.sale.paid'")).toEqual([{ n: 2 }])
  })

  it('opens the tab again when the payment does not complete, to add to and pay later', async () => {
    const other = await openTab('Sam')
    expect((await charge(other, basket([[s.crisps, 2]], 240))).status).toBe(200)
    const made = await settle(other, 240)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    await commit(unit => cancelIntent(unit.view(), made.body.intentId))
    expect(await tab(other)).toMatchObject({ state: 'open', intent_id: null, total_minor: 240 })
    expect(await salesOn(other)).toEqual([{ state: 'awaiting_payment' }])
    expect((await charge(other, basket([[s.crisps, 1]], 120))).status).toBe(200)
    const again = await settle(other, 360)
    expect(again.status, JSON.stringify(again.body)).toBe(200)
    await inContext(() => attest({ intentId: again.body.intentId, providerAccountId: cash, method: 'cash' }), seller)
    expect(await tab(other)).toMatchObject({ state: 'settled', total_minor: 360 })
  })

  it('settles a tab of more sales than a unit holds statements, announcing every sale paid', async () => {
    const long = await openTab('Jo')
    const saleIds: string[] = []
    for (let i = 0; i < 40; i++) saleIds.push((await charge(long, basket([[s.crisps, 1]], 120))).body.saleId)
    const made = await settle(long, 4800)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await inContext(() => attest({ intentId: made.body.intentId, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
    expect(await tab(long)).toMatchObject({ state: 'settled', total_minor: 4800 })
    const announced = await rows<{ saleId: string }>("SELECT json_extract(payload, '$.saleId') AS saleId FROM core_events WHERE name = 'bar.sale.paid' AND record_id IN (SELECT id FROM bar_sales WHERE tab_id = ?)", long)
    expect(announced.map(e => e.saleId).sort()).toEqual([...saleIds].sort())
  })
})

describe('taking a sale off a tab', () => {
  it('voids it and puts its stock back, and only while the tab is open', async () => {
    const id = await openTab('Alex')
    const level = await kegLevel()
    const used = await kegUsed(id)
    const charged = await charge(id, basket([[s.pint, 1]], 450))
    expect(await kegLevel()).toBe(level - 568)
    expect(await kegUsed(id)).toBe(used + 568)
    const reference = await referenceOf(charged.body.saleId)
    expect((await send('GET', `/api/bar/sales/${reference}`, undefined, supervisor)).body.canTakeOff).toBe(true)
    expect((await send('POST', `/api/bar/sales/${reference}/take-off`, {}, seller)).status).toBe(403)

    const taken = await send('POST', `/api/bar/sales/${reference}/take-off`, {}, supervisor)
    expect(taken.status, JSON.stringify(taken.body)).toBe(200)
    expect(await salesOn(id)).toEqual([{ state: 'void' }])
    expect(await tab(id)).toMatchObject({ state: 'open', total_minor: 0 })
    expect(await kegLevel()).toBe(level)
    expect(await kegUsed(id)).toBe(used)
    expect((await send('POST', `/api/bar/sales/${reference}/take-off`, {}, supervisor)).body.code).toBe('bar.tab.not-on-tab')

    const kept = await charge(id, basket([[s.crisps, 1]], 120))
    await settle(id, 120)
    expect((await send('POST', `/api/bar/sales/${await referenceOf(kept.body.saleId)}/take-off`, {}, supervisor)).body.code).toBe('bar.tab.not-on-tab')
  })
})

describe('refunding a sale paid through a tab', () => {
  it('refunds against the tab\'s payment and takes the income back', async () => {
    const id = await openTab('Robin')
    const charged = await charge(id, basket([[s.crisps, 3]], 360))
    const made = await settle(id, 360)
    await inContext(() => attest({ intentId: made.body.intentId, providerAccountId: cash, method: 'cash' }), seller)
    const reference = await referenceOf(charged.body.saleId)
    const line = (await send('GET', `/api/bar/sales/${reference}`, undefined, supervisor)).body.sale.lines[0].id as string
    const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refund-reason' AND slug = 'faulty'"))[0]!.id

    const before = await income()
    const asked = await send('POST', `/api/bar/sales/${reference}/refund`, { lines: [{ lineId: line, quantity: 1 }], expectedTotalMinor: 120, reasonTermId: reason, stockOutcome: 'returned' }, supervisor)
    expect(asked.status, JSON.stringify(asked.body)).toBe(200)
    expect(await rows('SELECT part_id FROM payments_refunds WHERE id = ?', asked.body.refundId)).toEqual([{ part_id: (await tab(id)).part_id }])
    await commit(unit => confirmRefund(unit.view(), asked.body.refundId, supervisor.accountId!))
    expect(await income()).toBe(before + 120)
  })

  it('spreads a refund of the tab made from Payments\' own screens over the tab\'s sales (money pass, R7)', async () => {
    const id = await openTab('Sasha')
    const first = await charge(id, basket([[s.crisps, 1]], 120))
    const second = await charge(id, basket([[s.crisps, 2]], 240))
    const made = await settle(id, 360)
    await inContext(() => attest({ intentId: made.body.intentId, providerAccountId: cash, method: 'cash' }), seller)
    const before = await income()
    const partId = (await tab(id)).part_id!
    const asked = await commit(unit => requestRefund(unit.view(), { partId, amountMinor: 300, requestedBy: supervisor.accountId! }))
    await commit(unit => confirmRefund(unit.view(), asked.refundId, supervisor.accountId!))
    const back = await rows<{ sale_id: string, amount: number }>(
      "SELECT l.sale_id, sum(r.amount_minor) AS amount FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id WHERE r.refund_id = ? AND r.state = 'succeeded' GROUP BY l.sale_id ORDER BY amount",
      asked.refundId,
    )
    expect(back).toEqual([{ sale_id: first.body.saleId, amount: 120 }, { sale_id: second.body.saleId, amount: 180 }].sort((a, b) => a.amount - b.amount))
    expect(await income()).toBe(before + 300)
  })
})
