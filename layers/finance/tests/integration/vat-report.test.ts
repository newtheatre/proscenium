// FIN-07's VAT return (docs/specs/box-office-payments-ledger/12-vat-report.md): VAT on sales and
// purchases by code from the ledger, by the day each posting happened, on either scheme.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, nowMs, setClock } from '#kit'
import { ensureSystemAccounts, postEntries } from '../../server/services'
import reportGet from '../../server/api/finance/vat/index.get'
import csvGet from '../../server/api/finance/vat/report.csv.get'
import { call, inContext, person, server, setModule } from '../../../../tests/integration/helpers'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const DAY = 86_400_000
const handle = server({ 'GET /api/finance/vat': reportGet, 'GET /api/finance/vat/report.csv': csvGet })
const treasurer = person(['finance.ledger.view', 'finance.ledger.export'])
const reader = person(['finance.ledger.view'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
// Each posting is recorded when it happened, as a till records it: a day's range then holds it (FIN-W1).
async function recorded(posting: Parameters<typeof postEntries>[1]) {
  setClock(posting.occurredAt ?? NOV_30)
  await commit(unit => postEntries(unit.view(), posting))
  setClock(NOV_30)
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))
const get = async (path: string, actor = treasurer) => {
  const response = await call(handle, 'GET', path, { actor: { ...actor, reassertedAt: nowMs() } })
  const text = await response.text()
  return { status: response.status, text, body: text.startsWith('{') ? JSON.parse(text) : null }
}

// A till sale, its refund, a fee with VAT on it and VAT moved with no code, the way
// Payments and a treasurer post them (BO-78, BAR-60).
const source = (module: string, id: string) => ({ module, type: `${module}.thing`, id })
const sale = (key: string, net: number, vat: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.deferred' }, amountMinor: net + vat, forModule: 'tickets' },
    { account: { key: 'tickets.income' }, amountMinor: -net, forModule: 'tickets', taxCode: 'standard', taxMinor: -vat },
    { account: { key: 'finance.vat-output' }, amountMinor: -vat, forModule: 'finance' },
  ],
})
const fee = (key: string, net: number, vat: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'payments.provider-fees' }, amountMinor: net, forModule: 'payments', taxCode: 'standard', taxMinor: vat },
    { account: { key: 'finance.vat-input' }, amountMinor: vat, forModule: 'finance' },
    { account: { key: 'tickets.deferred' }, amountMinor: -(net + vat), forModule: 'tickets' },
  ],
})
const journal = (key: string, vat: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'finance.vat-output' }, amountMinor: vat, forModule: 'finance' },
    { account: { key: 'tickets.deferred' }, amountMinor: -vat, forModule: 'tickets' },
  ],
})
// Ticket money credited to deferred income (a liability) as Box office posts it, and a purchase
// capitalised on an asset account.
const deferredSale = (key: string, net: number, vat: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.cash' }, amountMinor: net + vat, forModule: 'tickets' },
    { account: { key: 'tickets.deferred' }, amountMinor: -net, forModule: 'tickets', taxCode: 'standard', taxMinor: -vat },
    { account: { key: 'finance.vat-output' }, amountMinor: -vat, forModule: 'finance' },
  ],
})
const assetBought = (key: string, net: number, vat: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.cash' }, amountMinor: net, forModule: 'tickets', taxCode: 'standard', taxMinor: vat },
    { account: { key: 'finance.vat-input' }, amountMinor: vat, forModule: 'finance' },
    { account: { key: 'tickets.deferred' }, amountMinor: -(net + vat), forModule: 'tickets' },
  ],
})
const outsideSale = (key: string, net: number, at: number) => ({
  key, source: source('payments', key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.cash' }, amountMinor: net, forModule: 'tickets' },
    { account: { key: 'tickets.income' }, amountMinor: -net, forModule: 'tickets', taxCode: 'outside', taxMinor: 0 },
  ],
})

beforeAll(async () => {
  setClock(NOV_30)
  for (const id of ['finance', 'payments', 'tickets']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'tickets']) await ensureSystemAccounts(unit.view(), id)
  })
  await recorded(sale('fin07:1', 1000, 200, NOV_30))
  await recorded(sale('fin07:2', -250, -50, NOV_30))
  await recorded(fee('fin07:3', 100, 20, NOV_30))
  await recorded(journal('fin07:4', 30, NOV_30))
  await recorded(sale('fin07:5', 5000, 1000, NOV_30 - DAY))
  await recorded(deferredSale('fin07:6', 1000, 200, NOV_30 - 2 * DAY))
  await recorded(assetBought('fin07:7', 500, 100, NOV_30 - 2 * DAY))
  await recorded(outsideSale('fin07:8', 800, NOV_30 - 3 * DAY))
  await recorded(sale('fin07:9', 400, 80, NOV_30 - 3 * DAY))
})

describe('the VAT return (FIN-07)', () => {
  it('says there is nothing to report until the theatre is registered', async () => {
    expect((await get('/api/finance/vat?from=2026-11-30&to=2026-11-30')).body.report).toMatchObject({ registered: false })
  })

  it('gives sales and purchases by code from the ledger, a refund taking away, and VAT with no code as other VAT', async () => {
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    const { body } = await get('/api/finance/vat?from=2026-11-30&to=2026-11-30')
    expect(body.canExport).toBe(true)
    expect(body.report).toMatchObject({
      registered: true, scheme: 'standard', from: '2026-11-30', to: '2026-11-30',
      sales: [{ code: 'standard', label: 'Standard rate', netMinor: 750, taxMinor: 150 }],
      purchases: [{ code: 'standard', label: 'Standard rate', netMinor: 100, taxMinor: 20 }],
      otherOutputMinor: -30, otherInputMinor: 0, outputMinor: 120, inputMinor: 20, dueMinor: 100, ownFigures: [],
    })
  })

  it('counts a sale on the day it was made under cash accounting too', async () => {
    await set('finance.tax.scheme', 'cash')
    const { body } = await get('/api/finance/vat?from=2026-11-29&to=2026-11-29')
    expect(body.report).toMatchObject({ scheme: 'cash', sales: [{ code: 'standard', netMinor: 5000, taxMinor: 1000 }], purchases: [], dueMinor: 1000 })
    await set('finance.tax.scheme', 'standard')
  })

  it('counts a sale credited to a liability and a purchase debited to an asset in the rows', async () => {
    const { body } = await get('/api/finance/vat?from=2026-11-28&to=2026-11-28')
    expect(body.report).toMatchObject({
      sales: [{ code: 'standard', netMinor: 1000, taxMinor: 200 }],
      purchases: [{ code: 'standard', netMinor: 500, taxMinor: 100 }],
      otherOutputMinor: 0, otherInputMinor: 0, outputMinor: 200, inputMinor: 100, dueMinor: 100,
    })
  })

  it('leaves codes that are not on the VAT return off it', async () => {
    const { body } = await get('/api/finance/vat?from=2026-11-27&to=2026-11-27')
    expect(body.report.sales).toEqual([{ code: 'standard', label: 'Standard rate', netMinor: 400, taxMinor: 80 }])
    expect(body.report).toMatchObject({ purchases: [], otherOutputMinor: 0, outputMinor: 80, dueMinor: 80 })
  })

  it('refuses a range that runs backwards', async () => {
    const { status, body } = await get('/api/finance/vat?from=2026-11-30&to=2026-11-29')
    expect(status).toBe(422)
    expect(body.code).toBe('finance.vat.backwards')
  })

  it('downloads the same figures as a CSV, only for someone who may export the ledger', async () => {
    const csv = await get('/api/finance/vat/report.csv?from=2026-11-30&to=2026-11-30')
    expect(csv.status).toBe(200)
    expect(csv.text.split('\r\n')).toEqual(expect.arrayContaining([
      'VAT on sales,Standard rate,7.50,1.50', 'VAT on purchases,Standard rate,1.00,0.20', 'VAT on sales,Other VAT entries,,-0.30',
      'Output VAT,,,1.20', 'Input VAT,,,0.20', 'To pay (negative to reclaim),,,1.00',
    ]))
    expect((await get('/api/finance/vat/report.csv?from=2026-11-30&to=2026-11-30', reader)).status).toBe(403)
    expect((await get('/api/finance/vat?from=2026-11-30&to=2026-11-30', reader)).body.canExport).toBe(false)
    expect((await get('/api/finance/vat', person([]))).status).toBe(403)
  })
})
