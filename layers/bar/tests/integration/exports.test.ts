// The bar's CSV files (BAR-40, BAR-44; T-I29's export): the sales list as filtered, and the licensing
// file with openings, refusals with the product and reason, register checks and restricted sales.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import salesExport from '../../server/api/bar/sales/export.get'
import licensingExport from '../../server/api/bar/age-checks/export.get'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { recordRefusal, sign } from '../../server/age-checks'

const NOW = Date.UTC(2026, 10, 17, 20) // not-policy: a test's moment, 8pm in London
const DAY = '2026-11-17'
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'GET /api/bar/sales/export': salesExport,
  'GET /api/bar/age-checks/export': licensingExport,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell'], { reassertedAt: NOW })
const exporter = person(['bar.report.export'])
const viewer = person(['bar.sale.view', 'bar.age-check.view'])
const cash = newId('ppa')
const bar = { outlet: '', wine: '', crisps: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function download(path: string, actor = exporter) {
  const response = await call(handle, 'GET', path, { actor })
  return { status: response.status, type: response.headers.get('content-type'), text: await response.text() }
}
async function sell(key: string, lines: [string, number][], expectedTotalMinor: number) {
  const input = { outletId: bar.outlet, clientKey: key, lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck: 'id_checked' }
  const response = await call(handle, 'POST', '/api/payments/till/sale', { actor: seller, body: { panels: [{ basket: 'bar', input }] }, headers: { 'idempotency-key': newId('req') } })
  const body = await response.json() as any
  expect(response.status, JSON.stringify(body)).toBe(200)
  return body.intentId as string
}
const setSetting = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key as never, value, { reason: 'test', confirm: true }))
// A CSV line's cells with the quoting undone; then a titled table in the licensing file, as rows of cells.
const cells = (line: string) => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map(m => m[1]!.startsWith('"') ? m[1]!.slice(1, -1).replace(/""/g, '"') : m[1]!)
function table(text: string, title: string): string[][] {
  const block = text.split('\r\n\r\n').find(b => b.startsWith(`${title}\r\n`))!
  return block.split('\r\n').slice(1).filter(Boolean).map(cells)
}

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await commit(unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await setSetting('core.locale.time-zone', 'Europe/London')
  await setSetting('bar.age-check.description', true)
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Exports wine' })
    bar.wine = (await addProduct(v, { categoryId, name: 'Exports red', ageRestricted: true }, { name: '175ml', amountMinor: 600 }, seller.accountId!)).variantId
    bar.crisps = (await addProduct(v, { categoryId, name: 'Exports crisps' }, { amountMinor: 120 }, seller.accountId!)).variantId
    bar.outlet = addOutlet(v, { name: 'Exports bar', kind: 'bar' })
  })
  await commit(unit => openSession(unit.view(), { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  await inContext(() => ensureVocabularies('bar'))

  const paid = await sell('export-1-xxxxxx', [[bar.wine, 2], [bar.crisps, 1]], 1320)
  expect(await inContext(() => attest({ intentId: paid, providerAccountId: cash, method: 'cash' }), seller)).toMatchObject({ settled: true })
  await sell('export-2-xxxxxx', [[bar.wine, 1]], 600)
  const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.refusal-reason' AND slug = 'no-id'"))[0]!.id
  await commit(unit => recordRefusal(unit.view(), { outletId: bar.outlet, variantId: bar.wine, reasonTermId: reason, description: 'Green coat, "tall"' }, seller.accountId!))
  await commit(unit => sign(unit.view(), { fromDay: DAY, toDay: DAY }, exporter.accountId!))
})

describe('the bar sales export (BAR-40)', () => {
  it('is the list as filtered, with times on the wall clock and money in units', async () => {
    const file = await download('/api/bar/sales/export?state=paid')
    expect(file.status, file.text).toBe(200)
    expect(file.type).toContain('text/csv')
    const [head, ...lines] = file.text.trim().split('\r\n')
    expect(head).toBe('Reference,Time,Outlet,Items,Total,Refunded,State')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/^[^,]+,2026-11-17 20:00,Exports bar,3,13\.20,0\.00,Paid$/)
    expect((await download('/api/bar/sales/export')).text.trim().split('\r\n')).toHaveLength(3)
  })

  it('is audited, and needs bar.report.export', async () => {
    expect((await rows<{ n: number }>("SELECT count(*) AS n FROM core_audit WHERE action = 'export' AND ability = 'bar.report.export'"))[0]!.n).toBeGreaterThan(0)
    expect((await download('/api/bar/sales/export', viewer)).status).toBe(403)
  })
})

describe('the licensing export (BAR-44, T-I29)', () => {
  it('carries the openings, the refusal with its product, reason and description, the check, and restricted sales by day', async () => {
    const file = await download(`/api/bar/age-checks/export?from=${DAY}&to=${DAY}`)
    expect(file.status, file.text).toBe(200)
    expect(table(file.text, 'Openings')).toEqual([['Day', 'Outlet', 'Performance', 'Opened', 'Closed'], [DAY, 'Exports bar', '', '2026-11-17 20:00', '']])
    const refusals = table(file.text, 'Refusals')
    expect(refusals[0]).toEqual(['Time', 'Outlet', 'Product refused', 'Reason', 'Description'])
    expect(refusals.slice(1).map(r => [r[0], r[1], r[2], r[4]])).toEqual([['2026-11-17 20:00', 'Exports bar', 'Exports red, 175ml', 'Green coat, "tall"']])
    expect(table(file.text, 'Register checks')).toEqual([['From', 'To', 'Outlet', 'Refusals', 'Signed'], [DAY, DAY, 'Every outlet', '1', '2026-11-17 20:00']])
    // The unpaid sale is not counted; crisps are not restricted.
    expect(table(file.text, 'Restricted products sold')).toEqual([['Day', 'Product', 'Quantity'], [DAY, 'Exports red, 175ml', '2']])
  })

  it('names no one and holds no account id', async () => {
    const file = await download(`/api/bar/age-checks/export?from=${DAY}&to=${DAY}`)
    for (const who of [seller, exporter]) expect(file.text).not.toContain(who.accountId!)
    expect(file.text).not.toMatch(/Test Person|acc_/)
  })

  it('counts nothing outside the range, and refuses a range that ends before it starts', async () => {
    const later = await download('/api/bar/age-checks/export?from=2026-11-18&to=2026-11-30')
    expect(table(later.text, 'Openings')).toHaveLength(1)
    expect(table(later.text, 'Refusals')).toHaveLength(1)
    expect((await download('/api/bar/age-checks/export?from=2026-11-18&to=2026-11-17')).status).toBe(422)
    expect((await download(`/api/bar/age-checks/export?from=${DAY}&to=${DAY}`, viewer)).status).toBe(403)
  })
})
