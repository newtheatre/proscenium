// BAR-45 (T-I30): the bar where people look. An opening trades for the day's performance next to end;
// its takings show on the performance's Bar tab, Front of house's figure and the night report; search
// finds products, stock items and sales for those who may open them; each health check fails when planted.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type UnitView } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import createVenue from '../../../core/server/api/core/venues/index.post'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import records from '../../../core/server/api/core/records.get'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import performanceTab from '../../server/api/bar/performances/[performance].get'
import searchProducts from '../../server/api/bar/search/products.get'
import searchStock from '../../server/api/bar/search/stock-items.get'
import searchSales from '../../server/api/bar/search/sales.get'
import standardListener from '../../server/listeners/standard-price-list'
import tonightFigure from '../../server/contributions/front-of-house.tonight-figure/takings'
import reportSection from '../../server/contributions/front-of-house.report-section/bar'
import stockLevels from '../../server/contributions/core.health-check/stock-levels'
import paymentsWaiting from '../../server/contributions/core.health-check/payments-waiting'
import openingsLeftOpen from '../../server/contributions/core.health-check/openings-left-open'
import unpriced from '../../server/contributions/core.health-check/unpriced'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { addLocation, addStockItem, writeMovements } from '../../server/stock'
import { recordRefusal } from '../../server/age-checks'
import { openAndCharge } from '../../server/tabs'
import { writeOff } from '../../server/tab-records'

const NOW = Date.UTC(2026, 10, 17, 19) // not-policy: a test's moment, during the evening show
const DAY = '2026-11-17'
const HOUR = 3_600_000 // not-policy: an hour in ms
const handle = server({
  'POST /api/core/venues': createVenue,
  'GET /api/core/record-tabs': recordTabs,
  'GET /api/core/records': records,
  'POST /api/payments/till/sale': tillSalePost,
  'GET /api/bar/performances/:performance': performanceTab,
  'GET /api/bar/search/products': searchProducts,
  'GET /api/bar/search/stock-items': searchStock,
  'GET /api/bar/search/sales': searchSales,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.opening.manage', 'bar.tab.open'], { reassertedAt: NOW })
const reader = person(['bar.report.view', 'bar.sale.view', 'bar.stock.view', 'bar.product.manage'])
const nobody = person(['core.production.view'])
const manager = person(['bar.tab.write-off'], { reassertedAt: NOW })
const cash = newId('ppa')
const show = { matinee: '', evening: '', outlet: '', pint: '', crisps: '', stockItem: '', location: '', reference: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function committed<T>(fn: (unit: UnitView) => Promise<T>, actor: Actor): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit.view())
    await unit.commit()
    return out
  }, actor)
}
async function ask(method: string, path: string, actor = reader, body?: unknown) {
  const response = await call(handle, method, path, { actor, body })
  return { status: response.status, body: await response.json() as any }
}
async function sell(key: string, lines: [string, number][], expectedTotalMinor: number) {
  const input = { outletId: show.outlet, clientKey: key, lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck: 'id_checked' }
  const response = await call(handle, 'POST', '/api/payments/till/sale', { actor: seller, body: { panels: [{ basket: 'bar', input }] }, headers: { 'idempotency-key': newId('req') } })
  const body = await response.json() as { intentId: string }
  expect(response.status, JSON.stringify(body)).toBe(200)
  return body.intentId
}
const at = (hour: number, minute = 0) => Date.UTC(2026, 10, 17, hour, minute) // not-policy: GMT in November

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar', 'reports', 'front-of-house']) await setModule(id, true)
  const venue = await ask('POST', '/api/core/venues', person(['core.venue.manage']), { name: 'Bar venue' })
  expect(venue.status, JSON.stringify(venue.body)).toBe(200)
  const production = newId('prd')
  await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, \'The Seagull\', \'own\', \'published\', 1, 1, 0, 0, 0)').bind(production, production).run()
  for (const [key, starts, ends] of [['matinee', at(14), at(16, 30)], ['evening', at(18, 30), at(21)]] as const) {
    show[key] = newId('perf')
    await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, \'scheduled\', 0)')
      .bind(show[key], production, venue.body.venueId, venue.body.spaceId, starts, ends, DAY).run()
  }
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await commit(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit.view())
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit.view())
  })
  await commit(async (unit) => {
    const v = unit.view()
    const drinks = addCategory(v, { name: 'Look draught' })
    show.pint = (await addProduct(v, { categoryId: drinks, name: 'Look lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    show.crisps = (await addProduct(v, { categoryId: drinks, name: 'Look crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    show.outlet = addOutlet(v, { name: 'Look bar', kind: 'bar', spaceId: venue.body.spaceId })
    show.location = addLocation(v, { name: 'Look cellar' })
  })
  show.stockItem = await commit(unit => addStockItem(unit.view(), { name: 'Look lager keg', baseUnit: 'ml', packSize: 50000, packName: 'Keg', countUnitSize: 568 }))
  await commit(async (unit) => {
    writeMovements(unit.view(), [{ itemId: show.stockItem, locationId: show.location, kind: 'delivery', quantity: 50000, sourceType: 'test', sourceId: 'test', key: newId('key'), by: seller.accountId! }], NOW)
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await commit(unit => ensureSystemAccounts(unit.view(), 'bar'))
  await inContext(() => ensureVocabularies())

  // Two pints and a bag of crisps paid for, one pint refunded; a second sale is left waiting; one refusal.
  const paid = await sell('look-1-xxxxxxxxx', [[show.pint, 2], [show.crisps, 1]], 1020)
  expect(await inContext(() => attest({ intentId: paid, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
  await sell('look-2-xxxxxxxxx', [[show.crisps, 1]], 120)
  const pint = (await rows<{ id: string }>("SELECT l.id FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id WHERE s.client_key = 'look-1-xxxxxxxxx' AND l.variant_id = ?", show.pint))[0]!.id
  const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refund-reason' LIMIT 1"))[0]!.id
  const reversal = newId('bsrv')
  await env.DB.prepare("INSERT INTO bar_sale_reversals (id, sale_line_id, refund_id, state, quantity, amount_minor, reason_term, stock_outcome, requested_by, created_at, updated_at) VALUES (?, ?, ?, 'requested', 1, 450, ?, 'returned', ?, ?, ?)")
    .bind(reversal, pint, newId('rfd'), reason, seller.accountId, NOW, NOW).run()
  await env.DB.prepare("UPDATE bar_sale_reversals SET state = 'succeeded' WHERE id = ?").bind(reversal).run()
  const refusal = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refusal-reason' LIMIT 1"))[0]!.id
  await commit(unit => recordRefusal(unit.view(), { outletId: show.outlet, variantId: show.pint, reasonTermId: refusal }, seller.accountId!))
  show.reference = (await rows<{ reference: string }>("SELECT reference FROM bar_sales WHERE client_key = 'look-1-xxxxxxxxx'"))[0]!.reference
})

describe('the bar where people look (BAR-45)', () => {
  it('trades for the performance next to end, not the matinee already over', async () => {
    expect(await rows('SELECT performance_id FROM bar_openings WHERE outlet_id = ?', show.outlet)).toEqual([{ performance_id: show.evening }])
  })

  it('shows the performance\'s takings less refunds, its top sellers and refusals on the Bar tab', async () => {
    const tab = await ask('GET', `/api/bar/performances/${show.evening}`)
    expect(tab.status, JSON.stringify(tab.body)).toBe(200)
    expect(tab.body.outlets).toEqual([{ outletId: show.outlet, outlet: 'Look bar', amountMinor: 570, currency: 'GBP', sales: 1 }])
    expect(tab.body.top.map((s: { label: string, quantity: number, amountMinor: number }) => [s.label, s.quantity, s.amountMinor])).toEqual([['Look lager, Pint', 1, 450], ['Look crisps', 1, 120]])
    expect(tab.body.refusals).toBe(1)
    const matinee = await ask('GET', `/api/bar/performances/${show.matinee}`)
    expect(matinee.body).toMatchObject({ outlets: [], top: [], openings: [], refusals: 0 })
  })

  it('lists the Bar tab only for those who may read the bar\'s reports', async () => {
    const tabs = async (actor: typeof reader) => (await ask('GET', `/api/core/record-tabs?record=core.performance&id=${show.evening}`, actor)).body.tabs.map((t: { id: string }) => t.id)
    expect(await tabs(reader)).toContain('bar.performance')
    expect(await tabs(nobody)).not.toContain('bar.performance')
    expect((await ask('GET', `/api/bar/performances/${show.evening}`, nobody)).status).toBe(403)
  })

  it('gives Front of house the night\'s takings and a section for the night report', async () => {
    expect(await inContext(() => tonightFigure.read(show.evening))).toMatchObject({ value: 570, unit: 'GBP', state: 'ok' })
    expect(await inContext(() => tonightFigure.read(show.matinee))).toMatchObject({ value: 0, state: 'ok' })
    expect(await inContext(() => reportSection.compile(show.evening))).toEqual([
      { label: 'bar.report.takings', value: 570, unit: 'GBP' },
      { label: 'Look bar', value: 570, unit: 'GBP' },
      { label: 'bar.report.refusals', value: 1 },
    ])
  })

  it('adds the performance\'s floating tabs written off to the night report, and leaves the matinee\'s alone', async () => {
    await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
    const basket = { outletId: show.outlet, clientKey: newId('key'), lines: [{ variantId: show.crisps, quantity: 1 }], expectedTotalMinor: 120 }
    const tab = (await committed(unit => openAndCharge(unit, { outletId: show.outlet, name: 'Look tab', basket }), seller)).id
    const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.write-off-reason' LIMIT 1"))[0]!.id
    await committed(unit => writeOff(unit, manager, tab, { reasonTermId: reason, expectedTotalMinor: 120 }), manager)
    expect(await inContext(() => reportSection.compile(show.evening))).toContainEqual({ label: 'bar.report.written-off', value: 120, unit: 'GBP' })
    expect((await inContext(() => reportSection.compile(show.matinee))).map(l => l.label)).not.toContain('bar.report.written-off')
  })

  it('finds products and stock items by name and a sale by reference, only for those who may open them', async () => {
    const found = async (route: string, q: string, type: string) => {
      const ids = (await ask('GET', `/api/bar/search/${route}?q=${encodeURIComponent(q)}`)).body.ids as string[]
      return (await ask('GET', `/api/core/records?type=${type}&ids=${ids.join(',')}`)).body.records.map((r: { title: string }) => r.title)
    }
    expect(await found('products', 'look lag', 'bar.product')).toEqual(['Look lager'])
    expect(await found('stock-items', 'KEG', 'bar.stock-item')).toEqual(['Look lager keg'])
    expect(await found('sales', show.reference.toLowerCase(), 'bar.sale')).toEqual([show.reference])
    for (const route of ['products', 'stock-items', 'sales']) expect((await ask('GET', `/api/bar/search/${route}?q=look`, nobody)).status).toBe(403)
  })

  it('passes each health check, then fails each when its condition is planted', async () => {
    const state = async (check: { check: () => Promise<{ state: string }> }) => (await inContext(() => check.check())).state
    for (const check of [stockLevels, paymentsWaiting, openingsLeftOpen, unpriced]) expect(await state(check)).toBe('ok')

    const trigger = (await rows<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'bar_stock_levels_from_movements'"))[0]!.sql
    await env.DB.prepare('DROP TRIGGER bar_stock_levels_from_movements').run()
    await env.DB.prepare('UPDATE bar_stock_levels SET quantity = quantity + 1 WHERE stock_item_id = ?').bind(show.stockItem).run()
    await env.DB.prepare(trigger).run()
    expect(await state(stockLevels)).toBe('failing')

    await commit(async unit => addProduct(unit.view(), { categoryId: (await rows<{ id: string }>("SELECT id FROM bar_categories WHERE name = 'Look draught'"))[0]!.id, name: 'Look unpriced' }, {}, seller.accountId!))
    expect(await state(unpriced)).toBe('warning')

    setClock(NOW + 2 * HOUR)
    expect(await state(paymentsWaiting)).toBe('warning')
    expect(await state(openingsLeftOpen)).toBe('ok')
    setClock(NOW + 25 * HOUR)
    expect(await state(openingsLeftOpen)).toBe('warning')
    setClock(NOW)
  })
})
