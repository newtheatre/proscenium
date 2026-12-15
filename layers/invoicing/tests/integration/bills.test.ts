// Bills in (Invoices and exports, IE-19 and IE-20; rules I-10, I-11, I-43, I-44): a supplier's bill
// logged with its file, submitted, sent back or approved by someone else, and posted once.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { setAccessProvider } from '#kit/access'
import { identityAccess } from '../../../core/server/identity/access'
import { ensureSystemAccounts } from '#modules/finance'
import upload from '../../../core/server/api/core/files/index.post'
import listGet from '../../server/api/invoicing/bills/index.get'
import listPost from '../../server/api/invoicing/bills/index.post'
import newGet from '../../server/api/invoicing/bills/new.get'
import oneGet from '../../server/api/invoicing/bills/[id].get'
import onePut from '../../server/api/invoicing/bills/[id].put'
import oneDelete from '../../server/api/invoicing/bills/[id].delete'
import filePost from '../../server/api/invoicing/bills/[id]/file.post'
import submitPost from '../../server/api/invoicing/bills/[id]/submit.post'
import approvePost from '../../server/api/invoicing/bills/[id]/approve.post'
import creditorsGet from '../../server/api/invoicing/creditors.get'
import vatGet from '../../server/api/invoicing/vat/index.get'
import returnPost from '../../server/api/invoicing/bills/[id]/return.post'
import payPost from '../../server/api/invoicing/bills/[id]/pay.post'
import creditPost from '../../server/api/invoicing/bills/[id]/credit.post'
import receivedPost from '../../server/api/invoicing/invoices/[id]/payments.post'
import ledgerAgrees from '../../server/contributions/core.health-check/ledger-agrees'
import reversePost from '../../../payments/server/api/payments/disbursements/[id]/reverse.post'
import { call, deliver, env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'

const NOV_24 = Date.UTC(2026, 10, 24, 12)
const handle = server({
  'POST /api/core/files': upload,
  'GET /api/invoicing/bills': listGet,
  'POST /api/invoicing/bills': listPost,
  'GET /api/invoicing/bills/new': newGet,
  'GET /api/invoicing/bills/:id': oneGet,
  'PUT /api/invoicing/bills/:id': onePut,
  'DELETE /api/invoicing/bills/:id': oneDelete,
  'POST /api/invoicing/bills/:id/file': filePost,
  'POST /api/invoicing/bills/:id/submit': submitPost,
  'POST /api/invoicing/bills/:id/approve': approvePost,
  'POST /api/invoicing/bills/:id/return': returnPost,
  'GET /api/invoicing/creditors': creditorsGet,
  'GET /api/invoicing/vat': vatGet,
  'POST /api/invoicing/bills/:id/pay': payPost,
  'POST /api/invoicing/bills/:id/credit': creditPost,
  'POST /api/invoicing/invoices/:id/payments': receivedPost,
  'POST /api/payments/disbursements/:id/reverse': reversePost,
})
const logger = person(['invoicing.bill.log'])
// Holds every bill ability, as an Owner would; still never approves a bill they logged.
const treasurer = person(['invoicing.bill.log', 'invoicing.bill.approve'])
const approver = person(['invoicing.bill.approve'])
const viewer = person(['invoicing.bill.view'])
const payer = person(['invoicing.bill.view', 'payments.disbursement.record'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))
const send = (method: string, path: string, body?: unknown, actor = logger) => {
  const fresh = actor.kind === 'person' ? { ...actor, reassertedAt: nowMs() } : actor
  const raw = body instanceof Uint8Array
  return call(handle, method, path, { actor: fresh, body: raw ? undefined : body, headers: { 'idempotency-key': crypto.randomUUID() } })
}
const json = async (method: string, path: string, body?: unknown, actor = logger) => {
  const response = await send(method, path, body, actor)
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
async function uploadPdf(billId: string, actor = logger): Promise<string> {
  const bytes = new TextEncoder().encode('%PDF-1.4\n% a supplier\'s invoice\n%%EOF\n')
  const response = await handle(new Request(`http://test/api/core/files?slot=invoicing.bill-file&owner=${billId}&name=invoice.pdf`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) },
    body: bytes as BodyInit,
  }))
  const body = await response.json() as { id: string }
  expect(response.status, JSON.stringify(body)).toBe(200)
  await deliver()
  return body.id
}

/** An account in the database with a site-wide role of these abilities, as the live site would find it. */
async function account(name: string, abilities: string[]): Promise<ReturnType<typeof person>> {
  const id = newId('acc')
  const roleId = newId('rol')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(id, name, NOV_24, NOV_24).run()
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Test role', 0, 1, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOV_24).run()
  for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
  await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOV_24 - 1000, NOV_24 - 1000).run()
  return person([], { accountId: id, reassertedAt: NOV_24 })
}

let expense: string
let n = 0
const line = (extra: Record<string, unknown> = {}) => ({ description: 'Timber for the set', quantityMilli: 1000, unitMinor: 12000, accountId: expense, ...extra })
async function logged(options: { name?: string, number?: string, lines?: unknown[], actor?: typeof logger } = {}): Promise<string> {
  const made = await json('POST', '/api/invoicing/bills', {
    party: { kind: 'one-off' },
    billToName: options.name ?? 'Trent Timber Ltd',
    supplierNumber: options.number ?? `TT-${++n}`,
    issueOn: '2026-11-20',
    lines: options.lines ?? [line()],
  }, options.actor ?? logger)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body.billId
}
const bill = async (id: string, actor = viewer) => (await json('GET', `/api/invoicing/bills/${id}`, undefined, actor)).body
async function submitted(options: Parameters<typeof logged>[0] = {}): Promise<string> {
  const id = await logged(options)
  const fileId = await uploadPdf(id, options.actor ?? logger)
  expect((await json('POST', `/api/invoicing/bills/${id}/file`, { fileId }, options.actor ?? logger)).status).toBe(200)
  const { version } = (await bill(id, options.actor ?? viewer)).bill
  const done = await json('POST', `/api/invoicing/bills/${id}/submit`, { version }, options.actor ?? logger)
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return id
}

beforeAll(async () => {
  setClock(NOV_24)
  for (const id of ['finance', 'payments', 'invoicing']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'invoicing']) await ensureSystemAccounts(unit.view(), id)
  })
  expense = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.general-expenses'"))[0]!.id
})

describe('logging a bill', () => {
  it('codes it to any expense account and keeps it a draft until submitted', async () => {
    const { choices } = (await json('GET', '/api/invoicing/bills/new')).body
    expect(choices.accounts.map((a: { id: string }) => a.id)).toContain(expense)
    expect(choices.accounts.some((a: { name: string }) => a.name === 'Other income')).toBe(false)
    const id = await logged()
    const shown = await bill(id)
    expect(shown.bill).toMatchObject({ direction: 'in', state: 'draft', billToName: 'Trent Timber Ltd', totalMinor: 12000, seriesId: null })
    expect(shown.lines).toHaveLength(1)
    expect(shown.canApprove).toBe(false)
  })

  it('refuses an income account on a line', async () => {
    const income = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.other-income'"))[0]!.id
    const made = await json('POST', '/api/invoicing/bills', { party: { kind: 'one-off' }, billToName: 'Trent Timber Ltd', supplierNumber: 'X-1', lines: [line({ accountId: income })] })
    expect(made.body.code).toBe('invoicing.line.account')
  })

  it('neither offers nor takes another module\'s expense account, which only that module posts to (I-07)', async () => {
    const fees = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'payments.provider-fees'"))[0]!.id
    const { choices } = (await json('GET', '/api/invoicing/bills/new')).body
    expect(choices.accounts.map((a: { id: string }) => a.id)).not.toContain(fees)
    const made = await json('POST', '/api/invoicing/bills', { party: { kind: 'one-off' }, billToName: 'Trent Timber Ltd', supplierNumber: 'X-2', lines: [line({ accountId: fees })] })
    expect(made.status).toBe(422)
    expect(made.body.code).toBe('invoicing.line.account')
  })

  it('needs the supplier\'s file before it is submitted (B-file-required)', async () => {
    const id = await logged()
    const { version } = (await bill(id)).bill
    const refused = await json('POST', `/api/invoicing/bills/${id}/submit`, { version })
    expect(refused.body.code).toBe('invoicing.bill.no-file')
    const fileId = await uploadPdf(id)
    expect((await json('POST', `/api/invoicing/bills/${id}/file`, { fileId })).status).toBe(200)
    expect((await json('POST', `/api/invoicing/bills/${id}/submit`, { version: (await bill(id)).bill.version })).status).toBe(200)
    const shown = await bill(id)
    expect(shown.bill.state).toBe('submitted')
    expect(shown.bill.dueOn).toBe('2026-12-20')
    expect(shown.fileUrl).toBe(`/files/${fileId}`)
  })

  it('refuses the same supplier number for the same supplier, naming the earlier bill (B-duplicate)', async () => {
    const first = await logged({ name: 'Midland Lighting', number: 'ML-100' })
    const again = await json('POST', '/api/invoicing/bills', { party: { kind: 'one-off' }, billToName: 'midland lighting', supplierNumber: 'ML-100', lines: [line()] })
    expect(again.status).toBe(409)
    expect(again.body.code).toBe('invoicing.bill.duplicate')
    expect(JSON.stringify(again.body)).toContain(first)
    // Another supplier may use the same number.
    await logged({ name: 'Castle Paints', number: 'ML-100' })
  })

  it('deletes a draft but not a submitted bill', async () => {
    const draft = await logged()
    expect((await json('DELETE', `/api/invoicing/bills/${draft}`, { version: (await bill(draft)).bill.version })).body).toEqual({ deleted: true })
    const sent = await submitted()
    expect((await json('DELETE', `/api/invoicing/bills/${sent}`, { version: (await bill(sent)).bill.version })).body.code).toBe('invoicing.bill.submitted')
  })
})

describe('approving a bill', () => {
  it('is never done by whoever logged it, whatever they hold (B-own-approval)', async () => {
    const id = await submitted({ actor: treasurer })
    const { bill: shown, canApprove } = await bill(id, treasurer)
    expect(canApprove).toBe(false)
    const refused = await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, treasurer)
    expect(refused.status).toBe(403)
    expect(refused.body.code).toBe('invoicing.bill.own')
    expect((await json('GET', '/api/invoicing/bills', undefined, treasurer)).body.rows.find((b: { id: string }) => b.id === id)).toMatchObject({ mine: true, mayApprove: false })
    expect((await json('GET', '/api/invoicing/bills?view=waiting', undefined, treasurer)).body.rows.map((b: { id: string }) => b.id)).not.toContain(id)
    expect((await bill(id, approver)).canApprove).toBe(true)
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)).status).toBe(200)
  })

  it('posts once: Dr the expense, Cr Creditors, and the bill is open', async () => {
    const id = await submitted()
    const { bill: shown } = await bill(id)
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: 99 }, approver)).body.code).toBe('invoicing.bill.total-differs')
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)).status).toBe(200)
    const after = (await bill(id)).bill
    expect(after).toMatchObject({ state: 'open' })
    const entries = await rows<{ key: string | null, amount: number }>(
      'SELECT a.system_key AS key, e.amount_minor AS amount FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE e.posting_id = ? ORDER BY e.amount_minor DESC', after.postingId)
    expect(entries).toEqual([{ key: 'invoicing.general-expenses', amount: 12000 }, { key: 'invoicing.payable', amount: -12000 }])
    const [posting] = await rows<{ purpose: string }>('SELECT purpose FROM finance_postings WHERE id = ?', after.postingId)
    expect(posting!.purpose).toBe('bill')
    // A second approval finds it already approved.
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: after.version, expectedTotalMinor: after.totalMinor }, approver)).body.code).toBe('invoicing.bill.not-submitted')
    expect((await rows('SELECT id FROM finance_postings WHERE source_id = ?', id)).length).toBe(1)
  })

  it('refuses a submitted bill still coded to another module\'s account, posting nothing (I-07)', async () => {
    const id = await submitted()
    const fees = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'payments.provider-fees'"))[0]!.id
    await env.DB.prepare('UPDATE invoicing_lines SET account_id = ? WHERE invoice_id = ?').bind(fees, id).run()
    const { bill: shown } = await bill(id)
    const refused = await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('invoicing.line.account')
    expect((await bill(id)).bill.state).toBe('submitted')
    expect(await rows('SELECT id FROM finance_postings WHERE source_id = ?', id)).toEqual([])
  })

  it('sends a bill back with a reason; the logger fixes it and submits again', async () => {
    const id = await submitted()
    const { bill: shown } = await bill(id)
    expect((await json('POST', `/api/invoicing/bills/${id}/return`, { version: shown.version, note: '' }, approver)).status).toBe(422)
    expect((await json('POST', `/api/invoicing/bills/${id}/return`, { version: shown.version, note: 'The quantity is 2, not 1.' }, approver)).status).toBe(200)
    const back = (await bill(id)).bill
    expect(back).toMatchObject({ state: 'draft', returnedNote: 'The quantity is 2, not 1.' })
    expect((await json('PUT', `/api/invoicing/bills/${id}`, {
      version: back.version, party: { kind: 'one-off' }, billToName: back.billToName, supplierNumber: back.number, issueOn: back.issueOn, lines: [line({ quantityMilli: 2000 })],
    })).status).toBe(200)
    expect((await json('POST', `/api/invoicing/bills/${id}/submit`, { version: (await bill(id)).bill.version })).status).toBe(200)
    expect((await bill(id)).bill).toMatchObject({ state: 'submitted', totalMinor: 24000, returnedNote: '' })
  })
})

describe('VAT on bills', () => {
  it('takes the VAT typed from the supplier\'s invoice and debits it to input VAT (V-bill-input)', async () => {
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    // The rate gives 2000 on 10000; the supplier charged 2001, which is what may be reclaimed.
    const id = await submitted({ lines: [line({ unitMinor: 10000, taxCode: 'standard', taxMinor: 2001 }), line({ description: 'Delivery', unitMinor: 500, taxCode: 'zero' })] })
    const { bill: shown, lines } = await bill(id)
    expect(lines.map((l: { taxCode: string, taxMinor: number }) => [l.taxCode, l.taxMinor])).toEqual([['standard', 2001], ['zero', 0]])
    expect(shown).toMatchObject({ netMinor: 10500, taxMinor: 2001, totalMinor: 12501 })
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)).status).toBe(200)
    const entries = await rows<{ key: string | null, amount: number, code: string, tax: number, forModule: string }>(
      'SELECT a.system_key AS key, e.amount_minor AS amount, e.tax_code AS code, e.tax_minor AS tax, e.for_module AS forModule FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE e.posting_id = ? ORDER BY e.amount_minor DESC',
      (await bill(id)).bill.postingId)
    expect(entries).toEqual([
      { key: 'invoicing.general-expenses', amount: 10000, code: 'standard', tax: 2001, forModule: null },
      { key: 'finance.vat-input', amount: 2001, code: 'none', tax: 0, forModule: 'finance' },
      { key: 'invoicing.general-expenses', amount: 500, code: 'zero', tax: 0, forModule: null },
      { key: 'invoicing.payable', amount: -12501, code: 'none', tax: 0, forModule: null },
    ])
    const report = (await json('GET', '/api/invoicing/vat?from=2026-11-01&to=2026-11-30', undefined, person(['invoicing.invoice.view', 'invoicing.bill.view']))).body.report
    expect(report.purchases.map((r: { code: string, netMinor: number, taxMinor: number }) => [r.code, r.netMinor, r.taxMinor])).toEqual([['standard', 10000, 2001], ['zero', 500, 0]])
    expect(report.inputMinor).toBe(2001)
    await set('finance.tax.registered', false)
  })
})

describe('telling approvers, and what we owe', () => {
  it('tells everyone who may approve a submitted bill but whoever logged it, once per submission (IE-20)', async () => {
    // Approvers are found the way the live site finds them, from grants in the database.
    const both = await account('Treasurer', ['invoicing.bill.log', 'invoicing.bill.approve'])
    const second = await account('Second', ['invoicing.bill.approve', 'invoicing.bill.view'])
    setAccessProvider({ ...identityAccess, actor: testAccess.actor })
    try {
      const id = await submitted({ actor: both })
      const told = async () => (await rows<{ account: string }>("SELECT account_id AS account FROM core_notifications WHERE type_key = 'invoicing.bill-waiting' AND subject_id = ?", id)).map(r => r.account)
      expect(await told()).toEqual([second.accountId])
      const shown = (await bill(id, second)).bill
      expect((await json('POST', `/api/invoicing/bills/${id}/return`, { version: shown.version, note: 'Wrong date.' }, second)).status).toBe(200)
      expect((await json('POST', `/api/invoicing/bills/${id}/submit`, { version: (await bill(id, both)).bill.version }, both)).status).toBe(200)
      expect(await told()).toEqual([second.accountId, second.accountId])
    }
    finally {
      setAccessProvider(testAccess)
    }
  })

  it('lists approved bills not yet paid, soonest due first, and needs the right to see bills (S5)', async () => {
    const id = await submitted({ name: 'Nottingham Lighting' })
    const { bill: shown } = await bill(id)
    await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)
    const owed = (await json('GET', '/api/invoicing/creditors', undefined, viewer)).body
    expect(owed.bills.find((b: { id: string }) => b.id === id)).toMatchObject({ name: 'Nottingham Lighting', owedMinor: 12000, daysOverdue: 0 })
    const dues = owed.bills.map((b: { dueOn: string }) => b.dueOn)
    expect(dues).toEqual([...dues].sort())
    expect(owed.owedMinor).toBe(owed.bills.reduce((n: number, b: { owedMinor: number }) => n + b.owedMinor, 0))
    expect((await json('GET', '/api/invoicing/creditors', undefined, person(['invoicing.invoice.view']))).status).toBe(403)
  })
})

describe('the list', () => {
  it('shows an approver what waits for them, and a viewer may not log or approve', async () => {
    const id = await submitted()
    const forApprover = (await json('GET', '/api/invoicing/bills', undefined, approver)).body
    expect(forApprover.canApprove).toBe(true)
    expect(forApprover.rows.find((b: { id: string }) => b.id === id)).toMatchObject({ state: 'submitted', mayApprove: true, mine: false })
    const waiting = (await json('GET', '/api/invoicing/bills?view=waiting', undefined, approver)).body.rows
    expect(waiting.map((b: { id: string }) => b.id)).toContain(id)
    expect(waiting.every((b: { state: string }) => b.state === 'submitted')).toBe(true)
    expect((await json('GET', '/api/invoicing/bills?view=waiting', undefined, viewer)).body.rows).toEqual([])
    const forViewer = (await json('GET', '/api/invoicing/bills', undefined, viewer)).body
    expect(forViewer).toMatchObject({ canLog: false, canApprove: false })
    expect((await json('POST', '/api/invoicing/bills', { party: { kind: 'one-off' }, billToName: 'X', lines: [] }, viewer)).status).toBe(403)
    expect(env).toBeDefined()
  })

  it('searches the supplier and the number, and lists paid bills under Paid', async () => {
    const id = await submitted()
    const { bill: shown } = await bill(id, approver)
    const found = (await json('GET', `/api/invoicing/bills?q=${encodeURIComponent(shown.billToName.split(' ')[0])}`, undefined, viewer)).body.rows
    expect(found.map((b: { id: string }) => b.id)).toContain(id)
    if (shown.number) expect((await json('GET', `/api/invoicing/bills?q=${encodeURIComponent(shown.number)}`, undefined, viewer)).body.rows.map((b: { id: string }) => b.id)).toContain(id)
    expect((await json('GET', '/api/invoicing/bills?view=settled', undefined, viewer)).body.rows.every((b: { state: string }) => b.state === 'closed')).toBe(true)
  })
})

describe('paying a bill (IE-22, IE-23)', () => {
  const balance = async (key: string) => (await rows<{ total: number }>(
    'SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ?', key))[0]!.total
  async function approved(): Promise<string> {
    const id = await submitted()
    const shown = (await bill(id)).bill
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)).status).toBe(200)
    return id
  }
  const pay = (id: string, body: Record<string, unknown>) => json('POST', `/api/invoicing/bills/${id}/pay`, { paidOn: '2026-11-24', ...body }, payer)
  let paid = ''

  it('records part and then the rest, debiting Creditors, and closes the bill once nothing is owed', async () => {
    paid = await approved()
    const shown = await bill(paid, payer)
    expect(shown.pay).toMatchObject({ methods: ['bank-transfer', 'cheque', 'theatre-card', 'petty-cash', 'parent-body'], payee: null })
    const [payable, bank, parent] = [await balance('invoicing.payable'), await balance('payments.bank'), await balance('payments.parent-body')]
    expect((await pay(paid, { amountMinor: 5000, method: 'bank-transfer', reference: 'BACS 118' })).status).toBe(200)
    expect((await bill(paid, payer)).bill).toMatchObject({ state: 'open', allocatedMinor: 5000 })
    const over = await pay(paid, { amountMinor: 8000, method: 'parent-body' })
    expect([over.status, over.body.code]).toEqual([409, 'invoicing.bill.over'])
    expect((await pay(paid, { amountMinor: 7000, method: 'parent-body' })).status).toBe(200)
    const after = await bill(paid, payer)
    expect(after.bill).toMatchObject({ state: 'closed', allocatedMinor: 12000 })
    expect(after.pay).toBeNull()
    expect(after.payments.map((p: { method: string, amountMinor: number }) => [p.method, p.amountMinor])).toEqual([['bank-transfer', 5000], ['parent-body', 7000]])
    expect([await balance('invoicing.payable') - payable, await balance('payments.bank') - bank, await balance('payments.parent-body') - parent]).toEqual([12000, -5000, -7000])
  })

  it('allocates a payment on the day it was paid, not the day it was recorded, for cash-accounting VAT (I-46)', async () => {
    const id = await approved()
    expect((await pay(id, { amountMinor: 12000, method: 'bank-transfer', paidOn: '2026-11-20' })).status).toBe(200)
    expect(await rows('SELECT on_date FROM invoicing_allocations WHERE invoice_id = ?', id)).toEqual([{ on_date: '2026-11-20' }])
  })

  it('refuses a bill not yet approved, and someone who may only see bills', async () => {
    const id = await submitted()
    const early = await pay(id, { amountMinor: 1000, method: 'cheque' })
    expect([early.status, early.body.code]).toEqual([409, 'invoicing.bill.not-open'])
    const viewerTry = await json('POST', `/api/invoicing/bills/${paid}/pay`, { amountMinor: 1000, method: 'cheque', paidOn: '2026-11-24' }, viewer)
    expect(viewerTry.status).toBe(403)
  })

  it('lists what the parent body paid on We owe, and reopens a bill whose payment is reversed', async () => {
    const owed = (await json('GET', '/api/invoicing/creditors', undefined, viewer)).body
    expect(owed.parentBody.filter((p: { id: string }) => p.id === paid).map((p: { amountMinor: number }) => p.amountMinor)).toEqual([7000])
    const parentPayment = (await bill(paid, payer)).payments.find((p: { method: string }) => p.method === 'parent-body')
    expect((await json('POST', `/api/payments/disbursements/${parentPayment.id}/reverse`, {}, payer)).status).toBe(200)
    expect((await bill(paid, payer)).bill).toMatchObject({ state: 'open', allocatedMinor: 5000 })
    expect((await json('GET', '/api/invoicing/creditors', undefined, viewer)).body.parentBody.some((p: { id: string }) => p.id === paid)).toBe(false)
  })

  it('offers the parent body first where the books go to a students\' union', async () => {
    await set('invoicing.exports.starter', 'union')
    expect((await bill(paid, payer)).pay.methods[0]).toBe('parent-body')
    await set('invoicing.exports.starter', 'journal')
  })
})

describe('credit notes from suppliers (IE-15; I-10, I-27 to I-29)', () => {
  const balance = async (key: string) => (await rows<{ total: number }>(
    'SELECT coalesce(sum(e.amount_minor), 0) AS total FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE a.system_key = ?', key))[0]!.total
  const receiver = person(['invoicing.bill.view', 'invoicing.payment.record'])
  async function approved(): Promise<string> {
    const id = await submitted()
    const shown = (await bill(id)).bill
    expect((await json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)).status).toBe(200)
    return id
  }
  async function credited(billId: string, netMinor: number, number: string, actor = logger) {
    const lineId = (await bill(billId)).lines[0].id
    return json('POST', `/api/invoicing/bills/${billId}/credit`, { lines: [{ lineId, netMinor }], number, issueOn: '2026-11-23', expectedTotalMinor: netMinor }, actor)
  }
  const approve = async (id: string, actor = approver) => {
    const shown = (await bill(id)).bill
    return json('POST', `/api/invoicing/bills/${id}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, actor)
  }
  let billId = ''

  it('logs one against an approved bill for someone else to approve, which reverses the bill for what it credits', async () => {
    billId = await approved()
    expect((await bill(billId, treasurer)).canCredit).toBe(true)
    const [payable, expenses] = [await balance('invoicing.payable'), await balance('invoicing.general-expenses')]
    const made = await credited(billId, 2000, 'CN-1', treasurer)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const note = await bill(made.body.creditNoteId)
    expect(note.bill).toMatchObject({ kind: 'credit_note', state: 'submitted', totalMinor: 2000, number: 'CN-1' })
    expect(note.credits.id).toBe(billId)
    const shown = (await bill(made.body.creditNoteId)).bill
    const differs = await json('POST', `/api/invoicing/bills/${made.body.creditNoteId}/approve`, { version: shown.version, expectedTotalMinor: 1999 }, approver)
    expect([differs.body.code, differs.body.reason]).toEqual(['invoicing.bill.total-differs', 'The total shown was £19.99 but the credit note comes to £20.00.'])
    const own = await approve(made.body.creditNoteId, treasurer)
    expect([own.status, own.body.code]).toEqual([403, 'invoicing.bill.own'])
    expect((await approve(made.body.creditNoteId)).status).toBe(200)
    expect((await bill(made.body.creditNoteId)).bill).toMatchObject({ state: 'closed', allocatedMinor: 2000 })
    expect((await bill(billId)).bill).toMatchObject({ state: 'open', allocatedMinor: 2000 })
    expect([await balance('invoicing.payable') - payable, await balance('invoicing.general-expenses') - expenses]).toEqual([2000, -2000])
  })

  it('refuses more than is left to credit, and the same credit note twice', async () => {
    const over = await credited(billId, 11000, 'CN-2')
    expect([over.status, over.body.code]).toEqual([409, 'invoicing.credit.over'])
    const twice = await credited(billId, 1000, 'CN-1')
    expect([twice.status, twice.body.code]).toEqual([409, 'invoicing.credit.duplicate'])
  })

  it('never credits a bill line for more than it was, named twice in one or across credit notes logged at once (I-27)', async () => {
    const id = await submitted({ lines: [line({ description: 'Paint', unitMinor: 3000 }), line()] })
    expect((await approve(id)).status).toBe(200)
    const [paint, timber] = (await bill(id)).lines.map((l: { id: string }) => l.id)
    const credit = (lineIds: string[], number: string) => json('POST', `/api/invoicing/bills/${id}/credit`, { lines: lineIds.map(lineId => ({ lineId, netMinor: 3000 })), number, issueOn: '2026-11-23', expectedTotalMinor: 3000 * lineIds.length })
    expect((await credit([paint, paint], 'CN-P1')).status).toBe(422)
    const raced = await Promise.all([credit([paint], 'CN-P2'), credit([paint], 'CN-P3')])
    expect(raced.map(r => r.status).sort()).toEqual([200, 409])
    expect(raced.find(r => r.status === 409)!.body.code).toBe('invoicing.credit.line-over')
    const again = await credit([paint], 'CN-P4')
    expect([again.status, again.body.code]).toEqual([409, 'invoicing.credit.line-over'])
    expect((await credit([timber], 'CN-P5')).status).toBe(200)
  })

  it('on a paid bill leaves money owed back, recorded as a payment received, and the ledger agrees', async () => {
    const paid = await approved()
    expect((await json('POST', `/api/invoicing/bills/${paid}/pay`, { amountMinor: 12000, method: 'bank-transfer', paidOn: '2026-11-24' }, payer)).status).toBe(200)
    const made = await credited(paid, 3000, 'CN-9')
    expect((await approve(made.body.creditNoteId)).status).toBe(200)
    const note = await bill(made.body.creditNoteId, receiver)
    expect(note.bill).toMatchObject({ state: 'open', allocatedMinor: 0 })
    expect(note.canReceive).toBe(true)
    const account = newId('ppa')
    await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(account, NOV_24, NOV_24).run()
    const back = await json('POST', `/api/invoicing/invoices/${made.body.creditNoteId}/payments`, { amountMinor: 3000, providerAccountId: account, receivedOn: '2026-11-24', reference: 'Refund 4471' }, receiver)
    expect(back.status, JSON.stringify(back.body)).toBe(200)
    expect((await bill(made.body.creditNoteId)).bill).toMatchObject({ state: 'closed', allocatedMinor: 3000 })
    expect((await inContext(() => ledgerAgrees.check())).state).toBe('ok')
  })

  it('discards one waiting for approval, and never sends one back', async () => {
    const made = await credited(billId, 500, 'CN-3')
    const back = await json('POST', `/api/invoicing/bills/${made.body.creditNoteId}/return`, { version: 0, note: 'Wrong supplier' }, approver)
    expect(back.body.code).toBe('invoicing.credit.not-returned')
    const { version } = (await bill(made.body.creditNoteId)).bill
    expect((await json('DELETE', `/api/invoicing/bills/${made.body.creditNoteId}`, { version })).status).toBe(200)
    expect((await json('GET', `/api/invoicing/bills/${made.body.creditNoteId}`, undefined, viewer)).status).toBe(404)
  })
})
