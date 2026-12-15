// Bar's figures for Reports (REP-21): takings and items sold count paid sales only, less refunds that
// went through, by outlet, category and price list, on the opening's operating day.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { readMeasure } from '#modules/core'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 17, 19) // not-policy: a test's moment
const DAY = '2026-11-17'
const handle = server({ 'POST /api/payments/till/sale': tillSalePost })
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.opening.manage'], { reassertedAt: NOW })
const reader = person(['bar.report.view'])
const cash = newId('ppa')
const stock = { outlet: '', drinks: '', snacks: '', pint: '', crisps: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function sell(key: string, lines: [string, number][], expectedTotalMinor: number) {
  const input = { outletId: stock.outlet, clientKey: key, lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck: 'id_checked' }
  const response = await call(handle, 'POST', '/api/payments/till/sale', { actor: seller, body: { panels: [{ basket: 'bar', input }] }, headers: { 'idempotency-key': newId('req') } })
  const body = await response.json() as { intentId: string }
  expect(response.status, JSON.stringify(body)).toBe(200)
  return body.intentId
}
const read = (id: string, query: Partial<Parameters<typeof readMeasure>[1]> = {}, actor = reader) =>
  inContext(() => readMeasure(`bar.${id}`, { from: DAY, to: DAY, by: [], ...query }, actor), actor)

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar', 'reports']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await commit(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit.view())
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit.view())
  })
  await commit(async (unit) => {
    const v = unit.view()
    stock.drinks = addCategory(v, { name: 'Figures draught' })
    stock.snacks = addCategory(v, { name: 'Figures snacks' })
    stock.pint = (await addProduct(v, { categoryId: stock.drinks, name: 'Figures lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    stock.crisps = (await addProduct(v, { categoryId: stock.snacks, name: 'Figures crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    stock.outlet = addOutlet(v, { name: 'Figures bar', kind: 'bar' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await commit(unit => ensureSystemAccounts(unit.view(), 'bar'))

  // One paid sale of a pint and two crisps, one bag refunded; a second sale is never paid.
  const paid = await sell('figures-1-xxxxxx', [[stock.pint, 1], [stock.crisps, 2]], 690)
  expect(await inContext(() => attest({ intentId: paid, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
  await sell('figures-2-xxxxxx', [[stock.pint, 3]], 1350)
  const crisps = (await rows<{ id: string }>("SELECT l.id FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id WHERE s.client_key = 'figures-1-xxxxxx' AND l.variant_id = ?", stock.crisps))[0]!.id
  await inContext(() => ensureVocabularies())
  const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refund-reason' LIMIT 1"))[0]!.id
  for (const state of ['succeeded', 'failed']) {
    const id = newId('bsrv')
    await env.DB.prepare("INSERT INTO bar_sale_reversals (id, sale_line_id, refund_id, state, quantity, amount_minor, reason_term, stock_outcome, requested_by, created_at, updated_at) VALUES (?, ?, ?, 'requested', 1, 120, ?, 'returned', ?, ?, ?)")
      .bind(id, crisps, newId('rfd'), reason, seller.accountId, NOW, NOW).run()
    await env.DB.prepare('UPDATE bar_sale_reversals SET state = ? WHERE id = ?').bind(state, id).run()
  }
})

describe('Bar\'s figures (REP-21)', () => {
  it('counts paid sales less refunds that went through, never an unpaid sale or a failed refund', async () => {
    expect(await read('takings')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 570, currency: 'GBP' }] })
    expect(await read('items-sold')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 2 }] })
  })
  it('breaks down by category and outlet, narrows by category, and answers none for a show it has none of', async () => {
    const byCategory = await read('takings', { by: ['bar.category'] })
    expect(byCategory.state === 'ok' && byCategory.rows).toEqual(expect.arrayContaining([
      { keys: { 'bar.category': stock.drinks }, value: 450, currency: 'GBP' },
      { keys: { 'bar.category': stock.snacks }, value: 120, currency: 'GBP' },
    ]))
    expect(await read('items-sold', { by: ['bar.outlet', 'performance'], filter: { key: 'bar.category', values: [stock.snacks] } }))
      .toEqual({ state: 'ok', rows: [{ keys: { 'bar.outlet': stock.outlet, 'performance': 'none' }, value: 1 }] })
  })
  it('counts nothing outside the period, and needs bar.report.view', async () => {
    expect(await read('takings', { from: '2026-11-18', to: '2026-11-30' })).toEqual({ state: 'ok', rows: [] })
    const nobody = person([])
    expect(await read('takings', {}, nobody).catch(e => e.code)).toBe('core.access.denied')
  })
})
