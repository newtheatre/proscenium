// An opening's summary (BAR-41, T-I26) and takings by method (BAR-42, T-I27): the figures equal the sum
// of the opening's sales and reversals, a split payment is shared over the ways it was paid, and the
// takings by method for a range equal the bar's income in the ledger, VAT and refunds included.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, confirmRefund, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import openingGet from '../../server/api/bar/openings/[id]/index.get'
import takingsGet from '../../server/api/bar/takings.get'
import saleGet from '../../server/api/bar/sales/[reference]/index.get'
import refundPost from '../../server/api/bar/sales/[reference]/refund.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { addLocation, addStockItem, setRecipe } from '../../server/stock'
import { recordRefusal } from '../../server/age-checks'

const NOW = Date.UTC(2026, 10, 17, 20) // not-policy: a test's moment
const DAY = '2026-11-17'
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'GET /api/bar/openings/:id': openingGet,
  'GET /api/bar/takings': takingsGet,
  'GET /api/bar/sales/:reference': saleGet,
  'POST /api/bar/sales/:reference/refund': refundPost,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.opening.manage'], { reassertedAt: NOW })
const manager = person(['bar.sale.refund', 'bar.sale.view', 'payments.session.open'], { reassertedAt: NOW })
const reader = person(['bar.sale.view', 'bar.report.view'])
const nobody = person(['core.production.view'])
const cash = newId('ppa')
const card = newId('ppa')
const bar = { outlet: '', pint: '', crisps: '', drinks: '', snacks: '', keg: '', opening: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function ask(method: string, path: string, actor = reader, body?: unknown) {
  const response = await call(handle, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
async function sell(key: string, lines: [string, number][], expectedTotalMinor: number) {
  const input = { outletId: bar.outlet, clientKey: key, lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck: 'id_checked' }
  const sold = await ask('POST', '/api/payments/till/sale', seller, { panels: [{ basket: 'bar', input }] })
  expect(sold.status, JSON.stringify(sold.body)).toBe(200)
  return sold.body.intentId as string
}
const setSetting = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key as never, value, { reason: 'test', confirm: true }))

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar', 'reports']) await setModule(id, true)
  for (const [id, provider, label] of [[cash, 'cash', 'Cash'], [card, 'attested-card', 'Card machine']]) {
    await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, ?, ?, '[\"desk\"]', 'live', 1, ?, ?)").bind(id, provider, label, NOW, NOW).run()
  }
  await commit(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit.view())
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit.view())
  })
  await setSetting('core.locale.time-zone', 'Europe/London')
  await setSetting('finance.tax.number', 'GB123456789')
  await setSetting('finance.tax.registered', true)
  const location = await commit(async unit => addLocation(unit.view(), { name: 'Summary cellar' }))
  bar.keg = await commit(unit => addStockItem(unit.view(), { name: 'Summary lager keg', baseUnit: 'ml', packSize: 50000, packName: 'Keg', countUnitSize: 568 }))
  await commit(async (unit) => {
    const v = unit.view()
    bar.drinks = addCategory(v, { name: 'Summary draught' })
    bar.snacks = addCategory(v, { name: 'Summary snacks' })
    bar.pint = (await addProduct(v, { categoryId: bar.drinks, name: 'Summary lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    bar.crisps = (await addProduct(v, { categoryId: bar.snacks, name: 'Summary crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    bar.outlet = addOutlet(v, { name: 'Summary bar', kind: 'bar', stockLocationId: location })
  })
  await commit(unit => setRecipe(unit.view(), bar.pint, { lines: [{ stockItemId: bar.keg, quantity: 568 }] }))
  await setSetting('payments.refunds.self-approve-up-to', 1000)
  for (const who of [seller, manager]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await commit(unit => ensureSystemAccounts(unit.view(), 'bar'))
  await inContext(() => ensureVocabularies())

  // Two pints and crisps split between the card machine and cash; crisps in cash; one left unpaid.
  const first = await sell('summary-1-xxxxxx', [[bar.pint, 2], [bar.crisps, 1]], 1020)
  await inContext(() => attest({ intentId: first, providerAccountId: card, method: 'card_attested', amountMinor: 400 }), seller)
  expect(await inContext(() => attest({ intentId: first, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
  const second = await sell('summary-2-xxxxxx', [[bar.crisps, 1]], 120)
  expect(await inContext(() => attest({ intentId: second, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
  await sell('summary-3-xxxxxx', [[bar.pint, 1]], 450)

  // One pint refunded, its stock returned.
  const reference = (await rows<{ reference: string }>("SELECT reference FROM bar_sales WHERE client_key = 'summary-1-xxxxxx'"))[0]!.reference
  const lines = (await ask('GET', `/api/bar/sales/${reference}`, manager)).body.sale.lines as { id: string, label: string }[]
  const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refund-reason' LIMIT 1"))[0]!.id
  const asked = await ask('POST', `/api/bar/sales/${reference}/refund`, manager, { lines: [{ lineId: lines.find(l => l.label === 'Summary lager, Pint')!.id, quantity: 1 }], expectedTotalMinor: 450, reasonTermId: reason, stockOutcome: 'returned' })
  expect(asked.status, JSON.stringify(asked.body)).toBe(200)
  await commit(unit => confirmRefund(unit.view(), asked.body.refundId, manager.accountId!))

  const refusal = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refusal-reason' LIMIT 1"))[0]!.id
  await commit(unit => recordRefusal(unit.view(), { outletId: bar.outlet, variantId: bar.pint, reasonTermId: refusal }, seller.accountId!))
  bar.opening = (await rows<{ id: string }>('SELECT id FROM bar_openings WHERE outlet_id = ?', bar.outlet))[0]!.id
})

describe('an opening\'s summary (BAR-41)', () => {
  it('adds up its paid sales less refunds, by category, with top sellers, stock used and refusals', async () => {
    const page = await ask('GET', `/api/bar/openings/${bar.opening}`)
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    expect(page.body.opening).toMatchObject({ id: bar.opening, outlet: 'Summary bar', operatingDay: DAY, state: 'open' })
    expect(page.body.totals).toEqual({ amountMinor: 690, sales: 2, refundedMinor: 450, discountMinor: 0 })
    expect(page.body.categories.map((c: any) => [c.category, c.quantity, c.amountMinor])).toEqual([['Summary draught', 1, 450], ['Summary snacks', 2, 240]])
    expect(page.body.top.map((s: any) => [s.label, s.quantity, s.amountMinor])).toEqual([['Summary crisps', 2, 240], ['Summary lager, Pint', 1, 450]])
    expect(page.body.stock).toMatchObject([{ stockItemId: bar.keg, quantity: 568 }])
    expect(page.body.refusals).toBe(1)
  })

  it('shares a split payment over the ways it was paid, and its takings by method equal its takings', async () => {
    const { methods, totals } = (await ask('GET', `/api/bar/openings/${bar.opening}`)).body
    const taken = Object.fromEntries(methods.map((m: any) => [m.label, m.takenMinor]))
    expect(taken).toEqual({ 'Card machine': 400, 'Cash': 740 })
    expect(methods.reduce((sum: number, m: any) => sum + m.takenMinor - m.refundedMinor, 0)).toBe(totals.amountMinor)
  })

  it('is for those who may read bar sales', async () => {
    expect((await ask('GET', `/api/bar/openings/${bar.opening}`, nobody)).status).toBe(403)
    expect((await ask('GET', '/api/bar/openings/bopn_nothing')).status).toBe(404)
  })
})

describe('takings by method (BAR-42)', () => {
  it('equal the bar\'s income in the ledger for the same days, VAT and refunds included', async () => {
    const report = await ask('GET', `/api/bar/takings?from=${DAY}&to=${DAY}`)
    expect(report.status, JSON.stringify(report.body)).toBe(200)
    const net = report.body.methods.reduce((sum: number, m: any) => sum + m.takenMinor - m.refundedMinor, 0)
    expect(net).toBe(690)
    expect(report.body.ledger).toEqual([{ currency: 'GBP', grossMinor: 690 }])
    expect((await rows<{ n: number }>('SELECT count(*) AS n FROM finance_entries WHERE tax_minor <> 0'))[0]!.n).toBeGreaterThan(0)
  })

  it('counts nothing outside the range, and needs bar.report.view', async () => {
    const later = await ask('GET', '/api/bar/takings?from=2026-11-18&to=2026-11-30')
    expect(later.body).toMatchObject({ methods: [], ledger: [] })
    expect((await ask('GET', `/api/bar/takings?from=${DAY}&to=${DAY}`, nobody)).status).toBe(403)
    expect((await ask('GET', '/api/bar/takings?from=2026-11-18&to=2026-11-17')).status).toBe(422)
  })
})
