// Settlements through Invoices (IE-25; I-19, I-36 to I-39; Companies S8 to S10, M2): approved, a settlement
// is drafted as a bill or an invoice from Companies' lines, locked; posting goes to Companies' accounts.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock, type Actor } from '#kit'
import { ensureSystemAccounts, vatReport } from '#modules/finance'
import { call, deliver, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import starter from '../../server/listeners/starter-profile'
import withdrawn from '../../server/listeners/withdraw-settlement'
import settlementApprove from '../../../companies/server/api/companies/settlements/[id]/approve.post'
import billGet from '../../server/api/invoicing/bills/[id].get'
import billPut from '../../server/api/invoicing/bills/[id].put'
import submitPost from '../../server/api/invoicing/bills/[id]/submit.post'
import approvePost from '../../server/api/invoicing/bills/[id]/approve.post'
import payPost from '../../server/api/invoicing/bills/[id]/pay.post'
import invoiceGet from '../../server/api/invoicing/invoices/[id].get'
import issuePost from '../../server/api/invoicing/invoices/[id]/issue.post'
import receivedPost from '../../server/api/invoicing/invoices/[id]/payments.post'
import creditPost from '../../server/api/invoicing/invoices/[id]/credit.post'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const bank = 'ppa_companybank'
const handle = server({
  'POST /api/companies/settlements/:id/approve': settlementApprove,
  'GET /api/invoicing/bills/:id': billGet,
  'PUT /api/invoicing/bills/:id': billPut,
  'POST /api/invoicing/bills/:id/submit': submitPost,
  'POST /api/invoicing/bills/:id/approve': approvePost,
  'POST /api/invoicing/bills/:id/pay': payPost,
  'GET /api/invoicing/invoices/:id': invoiceGet,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
  'POST /api/invoicing/invoices/:id/payments': receivedPost,
  'POST /api/invoicing/invoices/:id/credit': creditPost,
})
const finance = person(['companies.settlement.approve', 'invoicing.bill.log', 'invoicing.invoice.draft', 'invoicing.invoice.issue', 'invoicing.payment.record'])
const second = person(['invoicing.bill.approve', 'invoicing.invoice.credit', 'invoicing.invoice.view', 'payments.disbursement.record'])

async function req<T = any>(method: string, path: string, body?: unknown, actor: Actor = finance): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const balance = async (key: string) => (await rows<{ total: number }>(
  'SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ?', key))[0]!.total
const raised = async (id: string) => (await rows<{ id: string, direction: string }>("SELECT id, direction FROM invoicing_invoices WHERE source_module = 'companies' AND source_type = 'settlement' AND source_id = ? AND kind = 'invoice'", id))[0]
const settlementOf = async (id: string) => (await rows<{ state: string, invoice_ref: string | null, engagement: string }>(
  'SELECT s.state, s.invoice_ref, e.state AS engagement FROM companies_settlements s JOIN companies_engagements e ON e.id = s.engagement_id WHERE s.id = ?', id))[0]!

/** An agreed settlement with the given lines (positive is owed to the company), prepared by someone else. */
async function settlement(lines: { kind: string, label: string, amountMinor: number }[]): Promise<string> {
  const [companyId, engagementId, productionId, id] = [newId('cpy'), newId('cpe'), newId('prd'), newId('cps')]
  const balanceMinor = lines.reduce((n, l) => n + l.amountMinor, 0)
  await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, running_minutes, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, \'Medea\', \'visiting\', 90, \'draft\', 1, 1, 0, 0, 0)').bind(productionId, productionId).run()
  await rows('INSERT INTO companies_companies (id, name, legal_name, address, postcode, invoice_email, created_at, updated_at) VALUES (?, ?, \'Tin Can Theatre Ltd\', \'1 High Street\', \'NG1 1AA\', \'accounts@tincan.example\', 0, 0)', companyId, `Tin Can ${companyId}`)
  await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', ?, \'Medea\', \'completed\', \'GBP\', 0, 0)', engagementId, companyId, productionId)
  await rows('INSERT INTO companies_settlements (id, engagement_id, version, statement_as_of, gross_minor, basis_minor, balance_minor, currency, state, prepared_by, created_at, updated_at) VALUES (?, ?, 1, 0, 10000, 10000, ?, \'GBP\', \'agreed\', ?, 0, 0)',
    id, engagementId, balanceMinor, newId('acc'))
  for (const [i, l] of lines.entries())
    await rows('INSERT INTO companies_settlement_lines (id, settlement_id, kind, label, amount_minor, posts, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, 0, 0)', newId('cpsl'), id, l.kind, l.label, l.amountMinor, i + 1)
  const approved = await req('POST', `/api/companies/settlements/${id}/approve`, { balanceMinor })
  expect(approved.status, JSON.stringify(approved.body)).toBe(200)
  await deliver()
  return id
}

beforeAll(async () => {
  setClock(NOV_30)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'companies', 'invoicing']) await setModule(id, true)
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'companies', 'invoicing']) await ensureSystemAccounts(unit, id)
    await starter({ payload: { moduleId: 'invoicing' } } as never, unit)
  })
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_30, NOV_30).run()
})

describe('a settlement owed to the company becomes a bill (IE-25)', () => {
  let id = ''
  let billId = ''
  it.skipIf(keptOff('companies'))('drafts a bill from the lines that post, less the deposit kept, which Companies posts itself (M2)', async () => {
    id = await settlement([{ kind: 'company-share', label: 'Company share, 70%', amountMinor: 7000 }, { kind: 'adjustment', label: 'Bar tab', amountMinor: -500 }, { kind: 'deposit-kept', label: 'Deposit kept', amountMinor: -20 }])
    expect([await balance('companies.deposits-held'), await balance('companies.payable')]).toEqual([20, 0])
    const doc = (await raised(id))!
    expect(doc.direction).toBe('in')
    billId = doc.id
    const shown = (await req('GET', `/api/invoicing/bills/${billId}`, undefined, second)).body
    expect(shown.bill).toMatchObject({ state: 'draft', billToName: 'Tin Can Theatre Ltd', number: 'Medea, settlement 1', totalMinor: 6500, sourceModule: 'companies' })
    expect(shown.lines).toMatchObject([{ description: 'Company share, 70%', netMinor: 7000, accountId: null }, { description: 'Bar tab', netMinor: -500, accountId: null }])
    expect(shown.canEdit).toBe(false)
    const put = await req('PUT', `/api/invoicing/bills/${billId}`, { version: shown.bill.version, party: { kind: 'one-off' }, billToName: 'Tin Can', lines: [] })
    expect(put.body.code).toBe('invoicing.invoice.owned')
  })

  it.skipIf(keptOff('companies'))('needs no supplier\'s file to submit, and approval posts Companies\' share and income against Creditors', async () => {
    let { bill } = (await req('GET', `/api/invoicing/bills/${billId}`, undefined, second)).body
    const submitted = await req('POST', `/api/invoicing/bills/${billId}/submit`, { version: bill.version })
    expect(submitted.status, JSON.stringify(submitted.body)).toBe(200)
    bill = (await req('GET', `/api/invoicing/bills/${billId}`, undefined, second)).body.bill
    const approved = await req('POST', `/api/invoicing/bills/${billId}/approve`, { version: bill.version, expectedTotalMinor: 6500 }, second)
    expect(approved.status, JSON.stringify(approved.body)).toBe(200)
    expect([await balance('companies.company-share'), await balance('companies.other-income'), await balance('invoicing.payable')]).toEqual([7000, -520, -6500])
  })

  it.skipIf(keptOff('companies'))('pays the settlement and settles the engagement once the bill is paid in full (S9)', async () => {
    expect((await req('POST', `/api/invoicing/bills/${billId}/pay`, { amountMinor: 6000, method: 'bank-transfer', paidOn: '2026-11-30' }, second)).status).toBe(200)
    await deliver()
    expect((await settlementOf(id)).state).toBe('approved')
    expect((await req('POST', `/api/invoicing/bills/${billId}/pay`, { amountMinor: 500, method: 'bank-transfer', paidOn: '2026-11-30' }, second)).status).toBe(200)
    await deliver()
    expect(await settlementOf(id)).toMatchObject({ state: 'paid', engagement: 'settled' })
  })
})

describe('a settlement the company owes becomes an invoice (IE-25)', () => {
  let id = ''
  let invoiceId = ''
  it.skipIf(keptOff('companies'))('drafts an invoice to the company and issues it to hire income, noting it on the settlement', async () => {
    id = await settlement([{ kind: 'hire-fee', label: 'Hire fee', amountMinor: -30000 }, { kind: 'deposit-kept', label: 'Deposit kept', amountMinor: -50 }])
    expect(await balance('companies.deposits-held')).toBe(70)
    const doc = (await raised(id))!
    expect(doc.direction).toBe('out')
    invoiceId = doc.id
    const { invoice, lines } = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body
    expect(invoice).toMatchObject({ billToName: 'Tin Can Theatre Ltd', billToEmail: 'accounts@tincan.example', billToAddress: '1 High Street\nNG1 1AA', totalMinor: 30000 })
    expect(lines).toMatchObject([{ description: 'Hire fee', netMinor: 30000, ownerKey: expect.any(String) }])
    const issued = await req('POST', `/api/invoicing/invoices/${invoiceId}/issue`, { version: invoice.version, expectedTotalMinor: 30000, send: false })
    expect(issued.status, JSON.stringify(issued.body)).toBe(200)
    expect(await balance('companies.hire-income')).toBe(-30000)
    expect(await balance('companies.receivable')).toBe(0)
    await deliver()
    expect((await settlementOf(id)).invoice_ref).toBe(invoiceId)
  })

  it.skipIf(keptOff('companies'))('is paid with the invoice, and credited in full it is void and the engagement waits for a new version (S10)', async () => {
    expect((await req('POST', `/api/invoicing/invoices/${invoiceId}/payments`, { amountMinor: 30000, providerAccountId: bank, receivedOn: '2026-11-30', reference: 'TIN CAN' })).status).toBe(200)
    await deliver()
    expect(await settlementOf(id)).toMatchObject({ state: 'paid', engagement: 'settled' })
    const [line] = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body.lines
    const credit = await req('POST', `/api/invoicing/invoices/${invoiceId}/credit`, { lines: [{ lineId: line.id, netMinor: 30000 }], expectedTotalMinor: 30000 }, second)
    expect(credit.status, JSON.stringify(credit.body)).toBe(200)
    expect(await balance('companies.hire-income')).toBe(0)
    await deliver()
    expect(await settlementOf(id)).toMatchObject({ state: 'void', engagement: 'completed' })
    // Its deposit kept, posted by Companies at approval, is reversed so a new version posts it once.
    expect([await balance('companies.deposits-held'), await balance('companies.other-income')]).toEqual([20, -520])
    expect(await rows("SELECT action FROM core_audit WHERE record_type = 'companies.settlement' AND record_id = ? ORDER BY at, rowid", id)).toEqual([{ action: 'state' }, { action: 'update' }, { action: 'state' }, { action: 'state' }])
  })

  it.skipIf(keptOff('companies'))('raises nothing for a settlement with only a deposit kept', async () => {
    const only = await settlement([{ kind: 'deposit-kept', label: 'Deposit kept', amountMinor: -50 }])
    expect(await raised(only)).toBeUndefined()
  })
})

describe('a settlement Companies withdraws (Companies part 5)', () => {
  const withdraw = (settlementId: string) => commit(unit => withdrawn({ name: 'companies.settlement.withdrawn', payload: { settlementId } } as never, unit))
  const audited = async (docId: string) => rows("SELECT 1 FROM core_audit WHERE record_type = 'invoicing.invoice' AND record_id = ? AND action = 'delete'", docId)

  it.skipIf(keptOff('companies'))('deletes the draft invoice it raised, and a raised bill still waiting for approval', async () => {
    const owes = await settlement([{ kind: 'hire-fee', label: 'Hire fee', amountMinor: -12000 }])
    const invoiceId = (await raised(owes))!.id
    await withdraw(owes)
    expect(await raised(owes)).toBeUndefined()
    expect(await rows('SELECT 1 FROM invoicing_lines WHERE invoice_id = ?', invoiceId)).toEqual([])
    expect(await audited(invoiceId)).toHaveLength(1)

    const owed = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 4000 }])
    const billId = (await raised(owed))!.id
    const { bill } = (await req('GET', `/api/invoicing/bills/${billId}`, undefined, second)).body
    expect((await req('POST', `/api/invoicing/bills/${billId}/submit`, { version: bill.version })).status).toBe(200)
    await withdraw(owed)
    expect(await raised(owed)).toBeUndefined()
  })

  it.skipIf(keptOff('companies'))('leaves an issued invoice for a person to credit, and does nothing twice', async () => {
    const owes = await settlement([{ kind: 'hire-fee', label: 'Hire fee', amountMinor: -9000 }])
    const invoiceId = (await raised(owes))!.id
    const { invoice } = (await req('GET', `/api/invoicing/invoices/${invoiceId}`)).body
    expect((await req('POST', `/api/invoicing/invoices/${invoiceId}/issue`, { version: invoice.version, expectedTotalMinor: 9000, send: false })).status).toBe(200)
    await withdraw(owes)
    await withdraw(owes)
    expect((await raised(owes))!.id).toBe(invoiceId)
    expect(await audited(invoiceId)).toEqual([])
  })
})

describe('a settlement with lines both ways, on a VAT-registered theatre (ruling R6)', () => {
  it.skipIf(keptOff('companies'))('invoices each line on its own with its own code, the company share shown as a deduction outside the scope', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      const id = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 2000 }, { kind: 'hire-fee', label: 'Hire fee', amountMinor: -5000 }])
      const doc = (await raised(id))!
      expect(doc.direction).toBe('out')
      const { invoice, lines } = (await req('GET', `/api/invoicing/invoices/${doc.id}`)).body
      expect(lines).toMatchObject([
        { description: 'Company share', netMinor: -2000, taxCode: 'none', taxMinor: 0 },
        { description: 'Hire fee', netMinor: 5000, taxCode: 'standard', taxMinor: 1000 },
      ])
      expect(invoice).toMatchObject({ netMinor: 3000, taxMinor: 1000, totalMinor: 4000 })
      const differs = await req('POST', `/api/invoicing/invoices/${doc.id}/issue`, { version: invoice.version, expectedTotalMinor: 3000, send: false })
      expect(differs.body).toMatchObject({ code: 'invoicing.invoice.total-differs', reason: expect.stringMatching(/£30\.00.*£40\.00/) })
      const before = await Promise.all(['companies.company-share', 'companies.hire-income', 'finance.vat-output'].map(balance))
      const issued = await req('POST', `/api/invoicing/invoices/${doc.id}/issue`, { version: invoice.version, expectedTotalMinor: 4000, send: false })
      expect(issued.status, JSON.stringify(issued.body)).toBe(200)
      const after = await Promise.all(['companies.company-share', 'companies.hire-income', 'finance.vat-output'].map(balance))
      expect(after.map((v, i) => v - before[i]!)).toEqual([2000, -5000, -1000])
      const report = await inContext(() => vatReport('2026-11-30', '2026-11-30'))
      expect(report.sales).toEqual([expect.objectContaining({ code: 'standard', netMinor: 5000, taxMinor: 1000 })])
      const [share, fee] = lines as { id: string }[]
      const alone = await req('POST', `/api/invoicing/invoices/${doc.id}/credit`, { lines: [{ lineId: share!.id, netMinor: -2000 }], expectedTotalMinor: 1 }, second)
      expect([alone.status, alone.body.code]).toEqual([422, 'invoicing.credit.deduction-alone'])
      const credit = await req('POST', `/api/invoicing/invoices/${doc.id}/credit`, { lines: [{ lineId: share!.id, netMinor: -2000 }, { lineId: fee!.id, netMinor: 5000 }], expectedTotalMinor: 4000 }, second)
      expect(credit.status, JSON.stringify(credit.body)).toBe(200)
      const credited = await Promise.all(['companies.company-share', 'companies.hire-income', 'finance.vat-output'].map(balance))
      expect(credited).toEqual(before)
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })

  it.skipIf(keptOff('companies'))('posts the VAT on a bill\'s deduction as output VAT and reports it as a sale, the theatre\'s supply', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      const id = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 10000 }, { kind: 'adjustment', label: 'Bar tab', amountMinor: -1200 }])
      const doc = (await raised(id))!
      expect(doc.direction).toBe('in')
      const shown = (await req('GET', `/api/invoicing/bills/${doc.id}`, undefined, second)).body
      let bill = shown.bill
      expect(shown.lines).toMatchObject([
        { description: 'Company share', netMinor: 10000, taxCode: 'none', taxMinor: 0 },
        { description: 'Bar tab', netMinor: -1200, taxCode: 'standard', taxMinor: -240 },
      ])
      expect(bill).toMatchObject({ netMinor: 8800, taxMinor: -240, totalMinor: 8560 })
      expect((await req('POST', `/api/invoicing/bills/${doc.id}/submit`, { version: bill.version })).status).toBe(200)
      bill = (await req('GET', `/api/invoicing/bills/${doc.id}`, undefined, second)).body.bill
      const keys = ['companies.company-share', 'companies.other-income', 'finance.vat-output', 'finance.vat-input', 'invoicing.payable']
      const before = await Promise.all(keys.map(balance))
      const reportBefore = await inContext(() => vatReport('2026-11-30', '2026-11-30'))
      const approved = await req('POST', `/api/invoicing/bills/${doc.id}/approve`, { version: bill.version, expectedTotalMinor: 8560 }, second)
      expect(approved.status, JSON.stringify(approved.body)).toBe(200)
      const after = await Promise.all(keys.map(balance))
      expect(after.map((v, i) => v - before[i]!)).toEqual([10000, -1200, -240, 0, -8560])
      const report = await inContext(() => vatReport('2026-11-30', '2026-11-30'))
      const standard = (rows: { code: string, netMinor: number, taxMinor: number }[]) => rows.find(r => r.code === 'standard') ?? { netMinor: 0, taxMinor: 0 }
      expect([standard(report.sales).netMinor - standard(reportBefore.sales).netMinor, standard(report.sales).taxMinor - standard(reportBefore.sales).taxMinor]).toEqual([1200, 240])
      expect([standard(report.purchases).netMinor, standard(report.purchases).taxMinor]).toEqual([standard(reportBefore.purchases).netMinor, standard(reportBefore.purchases).taxMinor])
      expect([report.outputMinor - reportBefore.outputMinor, report.inputMinor - reportBefore.inputMinor]).toEqual([240, 0])
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })

  it.skipIf(keptOff('companies'))('takes the usual code on an adjustment in the company\'s favour: only the share and its top-up are outside VAT (ruling 7)', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      const id = await settlement([
        { kind: 'company-share', label: 'Company share', amountMinor: 2000 },
        { kind: 'guarantee-top-up', label: 'Guarantee top-up', amountMinor: 500 },
        { kind: 'adjustment', label: 'Programme sales', amountMinor: 300 },
        { kind: 'hire-fee', label: 'Hire fee', amountMinor: -5000 },
      ])
      const { lines } = (await req('GET', `/api/invoicing/invoices/${(await raised(id))!.id}`)).body
      expect(lines.map((l: { description: string, taxCode: string }) => [l.description, l.taxCode])).toEqual([
        ['Company share', 'none'],
        ['Guarantee top-up', 'none'],
        ['Programme sales', 'standard'],
        ['Hire fee', 'standard'],
      ])
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })

  it.skipIf(keptOff('companies'))('raises an invoice when the VAT turns what the company is owed into what it owes (ruling 11, INV-W2)', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      // Owed 50.00 before VAT, the company owes 140.00 once the hire's 190.00 VAT is on.
      const id = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 100_000 }, { kind: 'hire-fee', label: 'Hire fee', amountMinor: -95_000 }])
      const doc = (await raised(id))!
      expect(doc.direction).toBe('out')
      const { invoice, lines } = (await req('GET', `/api/invoicing/invoices/${doc.id}`)).body
      expect(lines).toMatchObject([
        { description: 'Company share', netMinor: -100_000, taxCode: 'none', taxMinor: 0 },
        { description: 'Hire fee', netMinor: 95_000, taxCode: 'standard', taxMinor: 19_000 },
      ])
      expect(invoice).toMatchObject({ netMinor: -5_000, taxMinor: 19_000, totalMinor: 14_000 })
      const keys = ['companies.company-share', 'companies.hire-income', 'finance.vat-output']
      const before = await Promise.all(keys.map(balance))
      const issued = await req('POST', `/api/invoicing/invoices/${doc.id}/issue`, { version: invoice.version, expectedTotalMinor: 14_000, send: false })
      expect(issued.status, JSON.stringify(issued.body)).toBe(200)
      const after = await Promise.all(keys.map(balance))
      expect(after.map((v, i) => v - before[i]!)).toEqual([100_000, -95_000, -19_000])
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })

  it.skipIf(keptOff('companies'))('still raises a bill when the company is owed after VAT too', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      const id = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 100_000 }, { kind: 'hire-fee', label: 'Hire fee', amountMinor: -50_000 }])
      expect((await raised(id))!.direction).toBe('in')
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })

  it.skipIf(keptOff('companies'))('raises a 0.00 invoice for a settlement whose gross comes to nothing, which closes on issue and settles it (ruling 23)', async () => {
    const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    try {
      // Owed 200.00 before VAT; the hire's 200.00 VAT brings it to nothing either way.
      const id = await settlement([{ kind: 'company-share', label: 'Company share', amountMinor: 120_000 }, { kind: 'hire-fee', label: 'Hire fee', amountMinor: -100_000 }])
      const doc = (await raised(id))!
      expect(doc.direction).toBe('out')
      const { invoice, lines } = (await req('GET', `/api/invoicing/invoices/${doc.id}`)).body
      expect(lines).toMatchObject([
        { description: 'Company share', netMinor: -120_000, taxCode: 'none', taxMinor: 0 },
        { description: 'Hire fee', netMinor: 100_000, taxCode: 'standard', taxMinor: 20_000 },
      ])
      expect(invoice).toMatchObject({ netMinor: -20_000, taxMinor: 20_000, totalMinor: 0, state: 'draft' })
      const keys = ['companies.company-share', 'companies.hire-income', 'finance.vat-output', 'invoicing.receivable']
      const before = await Promise.all(keys.map(balance))
      const issued = await req('POST', `/api/invoicing/invoices/${doc.id}/issue`, { version: invoice.version, expectedTotalMinor: 0, send: false })
      expect(issued.status, JSON.stringify(issued.body)).toBe(200)
      expect((await req('GET', `/api/invoicing/invoices/${doc.id}`)).body.invoice).toMatchObject({ state: 'closed', totalMinor: 0, number: expect.any(String) })
      const after = await Promise.all(keys.map(balance))
      expect(after.map((v, i) => v - before[i]!)).toEqual([120_000, -100_000, -20_000, 0])
      await deliver()
      expect(await settlementOf(id)).toMatchObject({ state: 'paid', invoice_ref: doc.id, engagement: 'settled' })
    }
    finally {
      await set('finance.tax.registered', false)
    }
  })
})
