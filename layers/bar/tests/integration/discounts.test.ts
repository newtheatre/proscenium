// A seller's discount on a bar line (BAR-17; T-I12): it needs the ability and a reason, stays within
// bar.sales.max-discount-percent and the line, and the line is stored net with its reason.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import freePost from '../../server/api/bar/sales/free.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 21) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/bar/sales/free': freePost,
})
const manager = person(['payments.session.open', 'bar.sale.sell', 'bar.sale.discount'], { reassertedAt: NOW })
const seller = person(['payments.session.open', 'bar.sale.sell'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function post(path: string, body: unknown, actor: Actor = manager) {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const setPercent = (n: number) => commit(unit => changeSetting(unit.view(), 'bar.sales.max-discount-percent', n, { reason: 'test' }))
const s = { outlet: '', beer: '', crisps: '', reason: '', wrong: '' }
type Line = [string, number, { amountMinor: number, reasonTermId: string }?]
const basket = (lines: Line[], expectedTotalMinor: number, clientKey = newId('key')) =>
  ({ outletId: s.outlet, clientKey, lines: lines.map(([variantId, quantity, discount]) => ({ variantId, quantity, ...(discount ? { discount } : {}) })), expectedTotalMinor })
const pay = (input: unknown, actor: Actor = manager) => post('/api/payments/till/sale', { panels: [{ basket: 'bar', input }] }, actor)

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  for (const who of [manager, seller]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  await commit(async (unit) => {
    const v = unit.view()
    const category = addCategory(v, { name: 'Discount drinks' })
    s.beer = (await addProduct(v, { categoryId: category, name: 'Discount bitter' }, { amountMinor: 450 }, manager.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId: category, name: 'Discount crisps' }, { amountMinor: 120 }, manager.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Discount outlet', kind: 'bar' })
  })
  await inContext(() => ensureVocabularies())
  s.reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.discount-reason' AND slug = 'long-wait'"))[0]!.id
  s.wrong = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refusal-reason' AND slug = 'no-id'"))[0]!.id
})

describe('a discount on a bar line (T-I12)', () => {
  it('is stored on the line with its reason, and the sale is net of it', async () => {
    const made = await pay(basket([[s.beer, 1, { amountMinor: 100, reasonTermId: s.reason }], [s.crisps, 1]], 470))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const lines = await rows('SELECT unit_minor, discount_minor, amount_minor, discount_reason_term FROM bar_sale_lines WHERE sale_id = (SELECT max(id) FROM bar_sales WHERE total_minor = 470) ORDER BY unit_minor DESC')
    expect(lines).toEqual([
      { unit_minor: 450, discount_minor: 100, amount_minor: 350, discount_reason_term: s.reason },
      { unit_minor: 120, discount_minor: 0, amount_minor: 120, discount_reason_term: null },
    ])
  })

  it('needs the ability', async () => {
    const refused = await pay(basket([[s.beer, 1, { amountMinor: 100, reasonTermId: s.reason }]], 350), seller)
    expect(refused.status).toBe(403)
  })

  it('needs a reason from the discount reasons', async () => {
    expect((await pay(basket([[s.beer, 1, { amountMinor: 100, reasonTermId: s.wrong }]], 350))).body.code).toBe('bar.discount.reason-unknown')
  })

  it('stays within the setting and the line', async () => {
    await setPercent(50)
    expect((await pay(basket([[s.beer, 1, { amountMinor: 300, reasonTermId: s.reason }]], 150))).body.code).toBe('bar.discount.over-limit')
    expect((await pay(basket([[s.beer, 2, { amountMinor: 450, reasonTermId: s.reason }]], 450))).status).toBe(200)
    await setPercent(0)
    expect((await pay(basket([[s.beer, 1, { amountMinor: 1, reasonTermId: s.reason }]], 449))).body.code).toBe('bar.discount.off')
    await setPercent(100)
    expect((await pay(basket([[s.beer, 1, { amountMinor: 451, reasonTermId: s.reason }]], 0))).body.code).toBe('bar.discount.over-limit')
  })

  it('completes a fully discounted basket with nothing to pay', async () => {
    const made = await post('/api/bar/sales/free', basket([[s.crisps, 1, { amountMinor: 120, reasonTermId: s.reason }]], 0))
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await rows('SELECT state, total_minor FROM bar_sales WHERE id = ?', made.body.saleId)).toEqual([{ state: 'paid', total_minor: 0 }])
  })
})
