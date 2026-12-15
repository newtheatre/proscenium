// Invoicing's figures for Reports and its erasure handler (spec 05): owed and overdue as a level on a
// day, by month and party kind; invoiced net of VAT less credit notes; a person's drafts go at erasure.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, nowMs, setClock } from '#kit'
import { ensureSystemAccounts } from '#modules/finance'
import starterListener from '../../server/listeners/starter-profile'
import listPost from '../../server/api/invoicing/invoices/index.post'
import oneGet from '../../server/api/invoicing/invoices/[id].get'
import issuePost from '../../server/api/invoicing/invoices/[id]/issue.post'
import paymentsPost from '../../server/api/invoicing/invoices/[id]/payments.post'
import erase from '../../server/contributions/core.erasure-handler/invoicing'
import { invoiced, monthEnds, owed } from '../../server/measures'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/invoicing/invoices': listPost,
  'GET /api/invoicing/invoices/:id': oneGet,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
  'POST /api/invoicing/invoices/:id/payments': paymentsPost,
})
const issuer = person(['invoicing.invoice.issue', 'invoicing.payment.record'])
const second = person(['invoicing.payment.record'])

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
const view = async (id: string, actor = issuer) => (await json('GET', `/api/invoicing/invoices/${id}`, undefined, actor)).body

let income: string
let bank: string
async function issued(lines: Record<string, unknown>[], extra: Record<string, unknown> = {}): Promise<{ id: string, lines: { id: string, netMinor: number, taxMinor: number }[] }> {
  const made = await json('POST', '/api/invoicing/invoices', { party: { kind: 'one-off' }, billToName: 'Lakeside Players', ...extra, lines: lines.map(l => ({ description: 'Hire of the studio', quantityMilli: 1000, accountId: income, ...l })) })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const { invoice } = await view(made.body.invoiceId)
  const done = await json('POST', `/api/invoicing/invoices/${invoice.id}/issue`, { version: invoice.version, expectedTotalMinor: invoice.totalMinor, send: false })
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return { id: invoice.id, lines: (await view(invoice.id)).lines }
}

beforeAll(async () => {
  setClock(NOV_24)
  for (const id of ['finance', 'payments', 'invoicing']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'invoicing']) await ensureSystemAccounts(unit.view(), id)
  })
  await commit(unit => starterListener({ payload: { moduleId: 'invoicing' } } as never, unit.view()))
  const { ensureVocabularies } = await import('../../../core/server/vocabularies/service')
  await inContext(() => ensureVocabularies())
  income = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.other-income'"))[0]!.id
  bank = 'ppa_measures_bank'
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_24, NOV_24).run()
})

let oneOff = ''
let personal = ''
beforeAll(async () => {
  await rows("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES ('acc_payer', 'Pat Payer', 'self', ?, ?)", NOV_24, NOV_24)
  oneOff = (await issued([{ unitMinor: 10000 }])).id
  personal = (await issued([{ unitMinor: 5000 }], { party: { kind: 'account', accountId: 'acc_payer' }, billToName: undefined })).id
  expect((await json('POST', `/api/invoicing/invoices/${oneOff}/payments`, { amountMinor: 4000, providerAccountId: bank, receivedOn: '2026-11-24', reference: 'PART' }, second)).status).toBe(200)
})

const total = (answer: unknown) => (answer as { rows: { value: number }[] }).rows.reduce((s, r) => s + r.value, 0)

describe('figures', () => {
  it('cuts a period into month ends, the last at the period end', () => {
    expect(monthEnds('2026-11-10', '2027-01-15')).toEqual([{ month: '2026-11', day: '2026-11-30' }, { month: '2026-12', day: '2026-12-31' }, { month: '2027-01', day: '2027-01-15' }])
    expect(monthEnds('2028-02-01', '2028-03-31').map(m => m.day)).toEqual(['2028-02-29', '2028-03-31'])
  })

  it('gives what is owed on the day after payments, by party kind, and nothing before issue', async () => {
    const byKind = await inContext(() => owed({ from: '2026-11-01', to: '2026-11-30', by: ['invoicing.party-kind'] }, false))
    expect(byKind).toEqual({ rows: expect.arrayContaining([
      { keys: { 'invoicing.party-kind': 'one-off' }, value: 6000, currency: 'GBP' },
      { keys: { 'invoicing.party-kind': 'person' }, value: 5000, currency: 'GBP' },
    ]) })
    expect(total(await inContext(() => owed({ from: '2026-11-01', to: '2026-11-23', by: [] }, false)))).toBe(0)
  })

  it('counts as overdue only once the due day (30 days on) has passed, month by month', async () => {
    const months = await inContext(() => owed({ from: '2026-11-01', to: '2027-01-31', by: ['month'] }, true))
    expect((months as { rows: unknown[] }).rows).toEqual([{ keys: { month: '2026-12' }, value: 11000, currency: 'GBP' }, { keys: { month: '2027-01' }, value: 11000, currency: 'GBP' }])
  })

  it('gives what was invoiced, net, by direction, and refuses a scope it cannot narrow by', async () => {
    expect(await inContext(() => invoiced({ from: '2026-11-01', to: '2026-11-30', by: ['invoicing.direction'] }))).toEqual({ rows: [{ keys: { 'invoicing.direction': 'out' }, value: 15000, currency: 'GBP' }] })
    expect(await inContext(() => owed({ from: '2026-11-01', to: '2026-11-30', by: [], scope: { production: 'prd_x' } }, false))).toBe('unsupported')
  })
})

describe('erasure', () => {
  it('deletes a person\'s drafts and their lines, and leaves issued invoices', async () => {
    const draft = await json('POST', '/api/invoicing/invoices', { party: { kind: 'account', accountId: 'acc_payer' }, lines: [{ description: 'Hire', quantityMilli: 1000, accountId: income, unitMinor: 100 }] })
    expect(draft.status, JSON.stringify(draft.body)).toBe(200)
    await commit(async unit => erase.erase(unit.view(), { accountId: 'acc_payer' }))
    expect(await rows('SELECT id FROM invoicing_invoices WHERE id = ?', draft.body.invoiceId)).toEqual([])
    expect(await rows('SELECT id FROM invoicing_lines WHERE invoice_id = ?', draft.body.invoiceId)).toEqual([])
    expect(await rows('SELECT id FROM invoicing_invoices WHERE id = ?', personal)).toHaveLength(1)
  })
})
