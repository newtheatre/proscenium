// An invoice or payment dated into a closed period (cross-module ruling R1): its VAT counts in the
// period its posting was filed in, so a filed return never changes and nothing misses a return.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, nowMs, setClock } from '#kit'
import { ensureSystemAccounts, vatReport } from '#modules/finance'
import { closePeriod } from '../../../finance/server/close'
import starterListener from '../../server/listeners/starter-profile'
import listPost from '../../server/api/invoicing/invoices/index.post'
import oneGet from '../../server/api/invoicing/invoices/[id].get'
import issuePost from '../../server/api/invoicing/invoices/[id]/issue.post'
import paymentsPost from '../../server/api/invoicing/invoices/[id]/payments.post'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const NOV_20 = Date.UTC(2026, 10, 20, 12) // not-policy: a test's moment
const DEC_10 = Date.UTC(2026, 11, 10, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/invoicing/invoices': listPost,
  'GET /api/invoicing/invoices/:id': oneGet,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
  'POST /api/invoicing/invoices/:id/payments': paymentsPost,
})
const issuer = person(['invoicing.invoice.issue'])
const receiver = person(['invoicing.payment.record'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))
const json = async (method: string, path: string, body?: unknown, actor = issuer) => {
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body, headers: { 'idempotency-key': crypto.randomUUID() } })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const output = async (from: string, to: string) => (await inContext(() => vatReport(from, to))).outputMinor

let income: string
const bank = 'ppa_late_vat_bank'
async function issued(unitMinor: number, issueOn: string): Promise<string> {
  const made = await json('POST', '/api/invoicing/invoices', { party: { kind: 'one-off' }, billToName: 'Lakeside Players', lines: [{ description: 'Hire of the studio', quantityMilli: 1000, accountId: income, unitMinor, taxCode: 'standard' }] })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const { invoice } = (await json('GET', `/api/invoicing/invoices/${made.body.invoiceId}`)).body
  const done = await json('POST', `/api/invoicing/invoices/${invoice.id}/issue`, { version: invoice.version, expectedTotalMinor: invoice.totalMinor, issueOn, send: false })
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return invoice.id
}
const closeNovember = async () => {
  for (const p of await rows<{ id: string }>("SELECT id FROM finance_periods WHERE ends_on < '2026-12-01' ORDER BY starts_on")) await commit(unit => closePeriod(unit.view(), p.id))
}

let onTime: string
let late: string
beforeAll(async () => {
  setClock(NOV_20)
  for (const id of ['finance', 'payments', 'invoicing']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'invoicing']) await ensureSystemAccounts(unit.view(), id)
  })
  await commit(unit => starterListener({ payload: { moduleId: 'invoicing' } } as never, unit.view()))
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies())
  income = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.other-income'"))[0]!.id
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_20, NOV_20).run()
  await set('finance.tax.number', 'GB123456789')
  await set('finance.tax.registered', true)
  onTime = await issued(1000, '2026-11-20')
  setClock(DEC_10)
  await closeNovember()
  late = await issued(5000, '2026-11-28')
})

describe('VAT dated into a closed period (ruling R1)', () => {
  it('counts an invoice backdated into a closed period in the period its posting was filed in', async () => {
    expect(await output('2026-11-01', '2026-11-30')).toBe(200)
    expect(await output('2026-12-01', '2026-12-31')).toBe(1000)
  })

  it('counts by when it was recorded when the range is not whole periods (FIN-W1)', async () => {
    expect(await output('2026-11-20', '2026-11-28')).toBe(200)
    expect(await output('2026-12-06', '2026-12-20')).toBe(1000)
  })

  it('under cash accounting counts a payment received in a closed period in the period it was filed in', async () => {
    await set('finance.tax.scheme', 'cash')
    expect(await output('2026-11-01', '2026-11-30')).toBe(0)
    for (const [id, amountMinor] of [[onTime, 1200], [late, 6000]] as const)
      expect((await json('POST', `/api/invoicing/invoices/${id}/payments`, { amountMinor, providerAccountId: bank, receivedOn: '2026-11-29', reference: 'LATE' }, receiver)).status).toBe(200)
    expect(await output('2026-11-01', '2026-11-30')).toBe(0)
    expect(await output('2026-12-01', '2026-12-31')).toBe(1200)
    expect(await output('2026-11-29', '2026-11-29')).toBe(0)
    expect(await output('2026-12-06', '2026-12-20')).toBe(1200)
    await set('finance.tax.scheme', 'standard')
  })
})
