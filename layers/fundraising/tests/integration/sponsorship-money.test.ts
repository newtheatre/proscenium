// A sponsorship's money (FR-32, IE-26; S3, I-19, I-36 to I-39): agreed, it is drafted as an invoice from
// Fundraising's lines, locked; issue credits sponsorship income; paid and credited reach the sponsorship.
// Without Invoices, a payment is banked through Payments, never beyond the agreed amount.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { ensureSystemAccounts } from '#modules/finance'
import { call, deliver, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import starter from '../../../invoicing/server/listeners/starter-profile'
import listPost from '../../server/api/fundraising/sponsorships/index.post'
import oneGet from '../../server/api/fundraising/sponsorships/[id]/index.get'
import onePatch from '../../server/api/fundraising/sponsorships/[id]/index.patch'
import paymentPost from '../../server/api/fundraising/sponsorships/[id]/payments.post'
import invoiceGet from '../../../invoicing/server/api/invoicing/invoices/[id].get'
import invoicePut from '../../../invoicing/server/api/invoicing/invoices/[id].put'
import issuePost from '../../../invoicing/server/api/invoicing/invoices/[id]/issue.post'
import receivedPost from '../../../invoicing/server/api/invoicing/invoices/[id]/payments.post'
import creditPost from '../../../invoicing/server/api/invoicing/invoices/[id]/credit.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const bank = 'ppa_sponsorbank'
const handle = server({
  'POST /api/fundraising/sponsorships': listPost,
  'GET /api/fundraising/sponsorships/:id': oneGet,
  'PATCH /api/fundraising/sponsorships/:id': onePatch,
  'POST /api/fundraising/sponsorships/:id/payments': paymentPost,
  'GET /api/invoicing/invoices/:id': invoiceGet,
  'PUT /api/invoicing/invoices/:id': invoicePut,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
  'POST /api/invoicing/invoices/:id/payments': receivedPost,
  'POST /api/invoicing/invoices/:id/credit': creditPost,
})
const officer = person(['fundraising.sponsorship.manage', 'invoicing.invoice.draft', 'invoicing.invoice.issue', 'invoicing.payment.record'])
const second = person(['invoicing.invoice.credit', 'invoicing.invoice.view'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = officer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const income = async () => (await rows<{ total: number }>(
  'SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = \'fundraising.sponsorship-income\''))[0]!.total
const sponsorship = async (id: string) => (await rows<{ invoice_id: string | null, received_minor: number }>('SELECT invoice_id, received_minor FROM fundraising_sponsorships WHERE id = ?', id))[0]!

let production = ''
const fields = (over: Record<string, unknown> = {}) => ({
  sponsorName: 'Acme Printing', contactName: 'Pat Acme', contactEmail: 'pat@acme.example', levelTermId: null, covers: 'production', seasonId: null, productionId: production,
  amountMinor: 50000, inKind: null, startsOn: '2026-12-01', endsOn: '2027-03-31', acknowledge: true, link: null, lookedAfterBy: null, note: null, ...over,
})
async function agreed(over: Record<string, unknown> = {}): Promise<string> {
  const made = await req('POST', '/api/fundraising/sponsorships', fields(over))
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  expect((await req('PATCH', `/api/fundraising/sponsorships/${made.body.sponsorshipId}`, { step: 'agree' })).status).toBe(200)
  await deliver()
  return made.body.sponsorshipId
}
const raised = async (id: string) => (await rows<{ id: string }>("SELECT id FROM invoicing_invoices WHERE source_module = 'fundraising' AND source_type = 'sponsorship' AND source_id = ? AND kind = 'invoice'", id))[0]?.id

beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising', 'invoicing']) await setModule(id, true)
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'fundraising', 'invoicing']) await ensureSystemAccounts(unit, id)
    await starter({ payload: { moduleId: 'invoicing' } } as never, unit)
  })
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_29, NOV_29).run()
  production = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'medea', 'Medea', 'own', 'published', 1, 1, 0, 0, ?)").bind(production, NOV_29).run()
})

describe('IE-26: an agreed sponsorship is invoiced', () => {
  let id = ''
  let invoiceId = ''
  it.skipIf(keptOff('invoicing'))('drafts an invoice to the sponsor from Fundraising\'s line, once, and locks its lines', async () => {
    id = await agreed()
    invoiceId = (await raised(id))!
    expect(invoiceId).toBeTruthy()
    const shown = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body
    expect(shown.invoice).toMatchObject({ state: 'draft', billToName: 'Acme Printing', billToEmail: 'pat@acme.example', totalMinor: 50000, sourceModule: 'fundraising' })
    expect(shown.lines).toMatchObject([{ description: 'Sponsorship of Medea, 2026-12-01 to 2027-03-31', netMinor: 50000, accountId: null, ownerKey: 'sponsorship', productionId: production }])
    expect(shown).toMatchObject({ canEdit: false, canDelete: true, canIssue: true })
    const put = await req('PUT', `/api/invoicing/invoices/${invoiceId}`, { version: shown.invoice.version, party: { kind: 'one-off' }, billToName: 'Acme', lines: [] })
    expect(put.body.code).toBe('invoicing.invoice.owned')
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'invoicing.invoice' AND record_id = ? AND action = 'create'", invoiceId)).toHaveLength(1)
  })

  it.skipIf(keptOff('invoicing'))('issues it to sponsorship income with the production, and links the invoice to the sponsorship', async () => {
    const { invoice } = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body
    const done = await req('POST', `/api/invoicing/invoices/${invoiceId}/issue`, { version: invoice.version, expectedTotalMinor: invoice.totalMinor, send: false })
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(await income()).toBe(-50000)
    expect(await rows("SELECT e.production_id FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = 'fundraising.sponsorship-income'")).toEqual([{ production_id: production }])
    await deliver()
    expect((await sponsorship(id)).invoice_id).toBe(invoiceId)
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/payments`, { receivedMinor: 100, receivedOn: '2026-11-29', providerAccountId: bank, reference: 'ACME' })).body.code).toBe('fundraising.sponsorship.by-invoice')
  })

  it.skipIf(keptOff('invoicing'))('marks it received once the invoice is paid, and a credit note takes the income back off', async () => {
    expect((await req('POST', `/api/invoicing/invoices/${invoiceId}/payments`, { amountMinor: 50000, providerAccountId: bank, receivedOn: '2026-11-29', reference: 'ACME 1' })).status).toBe(200)
    await deliver()
    expect((await sponsorship(id)).received_minor).toBe(50000)
    const [line] = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body.lines
    const credit = await req('POST', `/api/invoicing/invoices/${invoiceId}/credit`, { lines: [{ lineId: line.id, netMinor: 50000 }], expectedTotalMinor: 50000 }, second)
    expect(credit.status, JSON.stringify(credit.body)).toBe(200)
    expect(await income()).toBe(0)
    await deliver()
    expect((await sponsorship(id)).invoice_id).toBeNull()
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.sponsorship' AND record_id = ? AND action = 'update'", id)).toHaveLength(3)
  })

  it.skipIf(keptOff('invoicing'))('raises nothing for support in kind alone, and refuses issue once the sponsorship is withdrawn', async () => {
    const inKind = await agreed({ amountMinor: 0, inKind: 'Printing the programmes' })
    expect(await raised(inKind)).toBeUndefined()
    const later = await agreed({ sponsorName: 'Bright Lights' })
    const draft = (await raised(later))!
    expect((await req('PATCH', `/api/fundraising/sponsorships/${later}`, { step: 'withdraw', reason: 'The sponsor pulled out.' })).status).toBe(200)
    const { invoice } = (await req('GET', `/api/invoicing/invoices/${draft}`)).body
    expect((await req('POST', `/api/invoicing/invoices/${draft}/issue`, { version: invoice.version, expectedTotalMinor: invoice.totalMinor, send: false })).body.code).toBe('invoicing.owner.withdrawn')
  })
})

describe('FR-32 without Invoices: a payment banked', () => {
  it('credits sponsorship income through the bank, never beyond the agreed amount', async () => {
    await setModule('invoicing', false)
    const id = await agreed({ sponsorName: 'Castle Paints', amountMinor: 30000 })
    const pay = (receivedMinor: number) => req('POST', `/api/fundraising/sponsorships/${id}/payments`, { receivedMinor, receivedOn: '2026-11-29', providerAccountId: bank, reference: `CASTLE ${receivedMinor}` })
    expect((await pay(20000)).status).toBe(200)
    const over = await pay(20000)
    expect(over.body).toMatchObject({ code: 'fundraising.sponsorship.over-amount', detail: { agreed: '£300.00', received: '£400.00' } })
    expect((await sponsorship(id)).received_minor).toBe(20000)
    expect(await income()).toBe(-20000)
    const shown = (await req('GET', `/api/fundraising/sponsorships/${id}`)).body
    expect(shown).toMatchObject({ byInvoice: false, payments: [{ amountMinor: 20000 }] })
    expect(await raised(id)).toBeUndefined()
  })
})
