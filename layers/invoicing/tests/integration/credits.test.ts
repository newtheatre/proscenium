// Credit notes out and write-offs (Invoices and exports, IE-15 and IE-27; rules I-26 to I-28, I-44,
// I-45): a credit note reverses the lines it names and is allocated up to what is outstanding; a
// write-off posts the rest to bad debts once the invoice is overdue long enough. Neither is done by
// whoever issued the invoice.
import { beforeAll, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, nowMs, setClock } from '#kit'
import { ensureSystemAccounts, postEntries } from '#modules/finance'
import starterListener from '../../server/listeners/starter-profile'
import listPost from '../../server/api/invoicing/invoices/index.post'
import oneGet from '../../server/api/invoicing/invoices/[id].get'
import issuePost from '../../server/api/invoicing/invoices/[id]/issue.post'
import creditPost from '../../server/api/invoicing/invoices/[id]/credit.post'
import writeOffPost from '../../server/api/invoicing/invoices/[id]/write-off.post'
import paymentsPost from '../../server/api/invoicing/invoices/[id]/payments.post'
import giveBackPost from '../../server/api/invoicing/invoices/[id]/give-back.post'
import vatGet from '../../server/api/invoicing/vat/index.get'
import financeVatGet from '../../../finance/server/api/finance/vat/index.get'
import vatCsvGet from '../../../finance/server/api/finance/vat/report.csv.get'
import reliefPost from '../../server/api/invoicing/vat/relief/[id].post'
import ledgerAgrees from '../../server/contributions/core.health-check/ledger-agrees'
import unmappedAccounts from '../../server/contributions/core.health-check/unmapped-accounts'
import { call, deliver, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const NOV_24 = Date.UTC(2026, 10, 24, 12)
const DAY = 86_400_000
const handle = server({
  'POST /api/invoicing/invoices': listPost,
  'GET /api/invoicing/invoices/:id': oneGet,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
  'POST /api/invoicing/invoices/:id/credit': creditPost,
  'POST /api/invoicing/invoices/:id/write-off': writeOffPost,
  'POST /api/invoicing/invoices/:id/payments': paymentsPost,
  'POST /api/invoicing/invoices/:id/give-back': giveBackPost,
  'GET /api/invoicing/vat': vatGet,
  'GET /api/finance/vat': financeVatGet,
  'GET /api/finance/vat/report.csv': vatCsvGet,
  'POST /api/invoicing/vat/relief/:id': reliefPost,
})
// Issues invoices and could credit them, but never one they issued.
const issuer = person(['invoicing.invoice.issue', 'invoicing.payment.record', 'invoicing.invoice.credit', 'invoicing.invoice.write-off'])
const second = person(['invoicing.invoice.credit', 'invoicing.payment.record', 'payments.disbursement.record'])
const chair = person(['invoicing.invoice.write-off'])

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
const entriesOf = (postingId: string) => rows<{ key: string | null, amount: number, code: string, tax: number }>(
  'SELECT a.system_key AS key, e.amount_minor AS amount, e.tax_code AS code, e.tax_minor AS tax FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id WHERE e.posting_id = ? ORDER BY e.amount_minor DESC, a.system_key', postingId)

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
  bank = 'ppa_credits_bank'
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'other', 'Bank transfer', '[\"desk\"]', 'live', 1, ?, ?)").bind(bank, NOV_24, NOV_24).run()
})

describe('credit notes', () => {
  it('are never made by whoever issued the invoice (I-27)', async () => {
    const { id, lines } = await issued([{ unitMinor: 10000 }])
    expect((await view(id)).canCredit).toBe(false)
    const refused = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 10000 }], expectedTotalMinor: 10000 })
    expect(refused.status).toBe(403)
    expect(refused.body.code).toBe('invoicing.credit.own')
    expect((await view(id, second)).canCredit).toBe(true)
  })

  it('crediting the whole of an unpaid invoice numbers it, reverses the posting and closes the invoice', async () => {
    const { id, lines } = await issued([{ unitMinor: 10000 }])
    const done = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 10000 }], expectedTotalMinor: 10000 }, second)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect(done.body.number).toMatch(/^CN-\d{4}$/)
    const original = await view(id, second)
    expect(original.invoice).toMatchObject({ state: 'closed', allocatedMinor: 10000, label: 'credited' })
    expect(original.creditNotes).toEqual([expect.objectContaining({ id: done.body.creditNoteId, number: done.body.number, totalMinor: 10000 })])
    expect(original.canCredit).toBe(false)
    const note = await view(done.body.creditNoteId, second)
    expect(note.invoice).toMatchObject({ kind: 'credit_note', state: 'closed', totalMinor: 10000, label: 'credit-note' })
    expect(note.credits).toMatchObject({ id })
    expect(note.canRecordPayment).toBe(false)
    expect(await entriesOf(note.invoice.postingId)).toEqual([
      { key: 'invoicing.other-income', amount: 10000, code: 'none', tax: 0 },
      { key: 'invoicing.receivable', amount: -10000, code: 'none', tax: 0 },
    ])
    const [posting] = await rows<{ purpose: string }>('SELECT purpose FROM finance_postings WHERE id = ?', note.invoice.postingId)
    expect(posting!.purpose).toBe('credit_note')
    // Its PDF is made after issue, and it is never emailed as an invoice.
    await deliver()
    expect((await rows('SELECT id FROM invoicing_invoices WHERE id = ? AND pdf_file_id IS NOT NULL', done.body.creditNoteId)).length).toBe(1)
    expect((await rows('SELECT id FROM invoicing_reminders WHERE invoice_id = ?', done.body.creditNoteId)).length).toBe(0)
  })

  it('never credits more than is left, whatever earlier credit notes took', async () => {
    const { id, lines } = await issued([{ unitMinor: 6000 }, { description: 'Lighting', unitMinor: 4000 }])
    expect((await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 6001 }], expectedTotalMinor: 6001 }, second)).body.code).toBe('invoicing.credit.line-over')
    expect((await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 6000 }], expectedTotalMinor: 6000 }, second)).status).toBe(200)
    expect((await view(id, second)).invoice).toMatchObject({ state: 'open', allocatedMinor: 6000, label: 'part-paid' })
    expect((await view(id, second)).creditableMinor).toBe(4000)
    const again = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 6000 }], expectedTotalMinor: 6000 }, second)
    expect(again.status).toBe(409)
    expect(again.body.code).toBe('invoicing.credit.over')
  })

  it('never credits a line for more than it was, named twice in one or across credit notes (I-27)', async () => {
    const { id, lines } = await issued([{ unitMinor: 5000 }, { description: 'Lighting', unitMinor: 20000 }])
    const credit = (lineIds: string[]) => json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: lineIds.map(lineId => ({ lineId, netMinor: 5000 })), expectedTotalMinor: 5000 * lineIds.length }, second)
    const twice = await credit([lines[0]!.id, lines[0]!.id])
    expect(twice.status, JSON.stringify(twice.body)).toBe(422)
    expect((await credit([lines[0]!.id])).status).toBe(200)
    const after = await credit([lines[0]!.id])
    expect([after.status, after.body.code]).toEqual([409, 'invoicing.credit.line-over'])
    expect((await view(id, second)).creditNotes).toHaveLength(1)
    expect((await credit([lines[1]!.id])).status).toBe(200)
  })

  it('crediting a paid invoice leaves the rest open on the credit note as money to give back (I-credit-refund)', async () => {
    const { id, lines } = await issued([{ unitMinor: 5000 }])
    expect((await json('POST', `/api/invoicing/invoices/${id}/payments`, { amountMinor: 5000, providerAccountId: bank, receivedOn: '2026-11-24', reference: 'LAKESIDE' }, second)).status).toBe(200)
    expect((await view(id, second)).invoice.state).toBe('closed')
    const done = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 2000 }], expectedTotalMinor: 2000 }, second)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    expect((await view(done.body.creditNoteId, second)).invoice).toMatchObject({ state: 'open', allocatedMinor: 0, totalMinor: 2000, label: 'to-give-back' })
    expect((await view(id, second)).invoice).toMatchObject({ state: 'closed', allocatedMinor: 5000, label: 'paid' })
  })

  it('never offers to give back more than was received, less what was taken back (ruling 3)', async () => {
    const { id, lines } = await issued([{ unitMinor: 5000 }])
    expect((await json('POST', `/api/invoicing/invoices/${id}/payments`, { amountMinor: 5000, providerAccountId: bank, receivedOn: '2026-11-24', reference: 'WHOLE' }, second)).status).toBe(200)
    const done = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 2000 }], expectedTotalMinor: 2000 }, second)
    expect((await view(done.body.creditNoteId, second)).giveBack).toMatchObject({ leftMinor: 2000 })
    // Payments takes back 4000 of the payment as recorded by mistake, as reversePart does, Debtors included.
    const paid = (await rows<{ id: string }>("SELECT id FROM invoicing_allocations WHERE invoice_id = ? AND kind = 'payment'", id))[0]!.id
    const receivable = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.receivable'"))[0]!.id
    await commit(unit => postEntries(unit.view(), { key: 'taken-back', source: { module: 'finance', type: 'finance.correction', id: 'taken-back' }, kind: 'correction', entries: [{ account: receivable, amountMinor: 4000 }, { account: income, amountMinor: -4000 }] }))
    await env.DB.batch([
      env.DB.prepare("UPDATE invoicing_invoices SET allocated_minor = allocated_minor - 4000, state = 'open' WHERE id = ?").bind(id),
      env.DB.prepare("INSERT INTO invoicing_allocations (id, invoice_id, kind, amount_minor, reverses_id, on_date, created_at) VALUES ('iva_taken_back', ?, 'reversal', -4000, ?, '2026-11-24', ?)").bind(id, paid, nowMs()),
    ])
    expect((await view(done.body.creditNoteId, second)).giveBack).toMatchObject({ leftMinor: 1000 })
    const over = await json('POST', `/api/invoicing/invoices/${done.body.creditNoteId}/give-back`, { amountMinor: 2000, method: 'bank-transfer', paidOn: '2026-11-24', reference: 'BACK' }, second)
    expect(over.body.code).toBe('invoicing.give-back.over')
  })

  it('reverses half a line\'s net and half its VAT at the rate copied onto the line (V-credit-vat)', async () => {
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    const { id, lines } = await issued([{ unitMinor: 10000, taxCode: 'standard' }])
    expect(lines[0]).toMatchObject({ netMinor: 10000, taxMinor: 2000 })
    const done = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 5000 }], expectedTotalMinor: 6000 }, second)
    expect(done.status, JSON.stringify(done.body)).toBe(200)
    const note = await view(done.body.creditNoteId, second)
    expect(note.lines).toEqual([expect.objectContaining({ netMinor: 5000, taxMinor: 1000, taxCode: 'standard', taxRateBp: 2000 })])
    expect(await entriesOf(note.invoice.postingId)).toEqual([
      { key: 'invoicing.other-income', amount: 5000, code: 'standard', tax: 1000 },
      { key: 'finance.vat-output', amount: 1000, code: 'none', tax: 0 },
      { key: 'invoicing.receivable', amount: -6000, code: 'none', tax: 0 },
    ])
    await set('finance.tax.registered', false)
  })
})

describe('write-offs', () => {
  it('waits until the invoice is overdue long enough, refuses the issuer, and posts bad debts once (I-write-off)', async () => {
    const { id } = await issued([{ unitMinor: 7000 }])
    const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'invoicing.write-off-reason' AND slug = 'customer-gone'"))[0]!.id
    expect((await view(id, chair)).canWriteOff).toBe(false)
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 7000 }, chair)).body.code).toBe('invoicing.write-off.too-soon')
    // Due in 30 days, then 90 more overdue.
    advanceClock(121 * DAY)
    expect((await view(id, chair)).canWriteOff).toBe(true)
    expect((await view(id)).canWriteOff).toBe(false)
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 7000 })).body.code).toBe('invoicing.write-off.own')
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: 'not-a-term', expectedOutstandingMinor: 7000 }, chair)).body.code).toBe('invoicing.write-off.reason')
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 7000 }, chair)).status).toBe(200)
    const after = await view(id, chair)
    expect(after.invoice).toMatchObject({ state: 'closed', allocatedMinor: 7000, label: 'written-off' })
    const [allocation] = await rows<{ postingId: string, reason: string }>("SELECT posting_id AS postingId, reason_term AS reason FROM invoicing_allocations WHERE invoice_id = ? AND kind = 'write_off'", id)
    expect(allocation!.reason).toBe(reason)
    expect(await entriesOf(allocation!.postingId)).toEqual([
      { key: 'invoicing.bad-debts', amount: 7000, code: 'none', tax: 0 },
      { key: 'invoicing.receivable', amount: -7000, code: 'none', tax: 0 },
    ])
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 7000 }, chair)).body.code).toBe('invoicing.write-off.not-open')
  })

  it('refuses a credit note on an invoice with a write-off, which would give back money never received (ruling 3)', async () => {
    const { id, lines } = await issued([{ unitMinor: 10000 }])
    expect((await json('POST', `/api/invoicing/invoices/${id}/payments`, { amountMinor: 6000, providerAccountId: bank, receivedOn: '2026-11-24', reference: 'PART' }, second)).status).toBe(200)
    const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'invoicing.write-off-reason' AND slug = 'customer-gone'"))[0]!.id
    advanceClock(121 * DAY)
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 4000 }, chair)).status).toBe(200)
    expect((await view(id, second)).canCredit).toBe(false)
    expect((await view(id, second)).canCredit).toBe(false)
    const refused = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 10000 }], expectedTotalMinor: 10000 }, second)
    expect(refused.body.code).toBe('invoicing.credit.written-off')
  })
})

describe('the VAT report (IE-41)', () => {
  const reader = person(['invoicing.invoice.view', 'invoicing.bill.view'])
  const claimer = person(['invoicing.vat.claim', 'invoicing.bill.view'])
  const day = () => new Date(nowMs()).toISOString().slice(0, 10)
  const report = async (from: string, to: string) => (await json('GET', `/api/invoicing/vat?from=${from}&to=${to}`, undefined, reader)).body.report
  const vatOutputPosted = async (from: number, to: number) => (await rows<{ n: number | null }>(
    "SELECT sum(-e.amount_minor) AS n FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id JOIN finance_postings p ON p.id = e.posting_id WHERE a.system_key = 'finance.vat-output' AND p.source_module = 'invoicing' AND p.occurred_at >= ? AND p.occurred_at < ?", from, to))[0]!.n ?? 0

  it('needs the right to see bills as well as invoices', async () => {
    expect((await json('GET', '/api/invoicing/vat', undefined, person(['invoicing.invoice.view']))).status).toBe(403)
  })

  it('counts output VAT by time of supply, less credit notes, agreeing with the VAT account (V-report-agrees)', async () => {
    await set('finance.tax.number', 'GB123456789')
    await set('finance.tax.registered', true)
    const on = day()
    const started = nowMs()
    const { id, lines } = await issued([{ unitMinor: 10000, taxCode: 'standard' }])
    expect((await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 5000 }], expectedTotalMinor: 6000 }, second)).status).toBe(200)
    const today = await report(on, on)
    expect(today.sales).toEqual([expect.objectContaining({ code: 'standard', netMinor: 5000, taxMinor: 1000 })])
    expect(today.outputMinor).toBe(1000)
    expect(today.outputMinor).toBe(await vatOutputPosted(started, nowMs() + 1))
    // Finance's VAT return takes Invoices' own figures in place of its postings', so it says the same (FIN-07).
    const treasurer = person(['finance.ledger.view', 'finance.ledger.export'])
    expect((await json('GET', `/api/finance/vat?from=${on}&to=${on}`, undefined, treasurer)).body.report).toEqual({ ...today, relief: undefined })
    expect(today.ownFigures).toEqual(['invoicing'])
    const csv = await (await call(handle, 'GET', `/api/finance/vat/report.csv?from=${on}&to=${on}`, { actor: { ...treasurer, reassertedAt: nowMs() } })).text()
    expect(csv.split('\r\n')).toEqual(expect.arrayContaining(['VAT on sales,Standard rate,50.00,10.00', 'Output VAT,,,10.00', 'To pay (negative to reclaim),,,10.00']))
    // Supplied earlier, it counts on the day of supply, not the day it was issued.
    await issued([{ unitMinor: 3000, taxCode: 'standard' }], { suppliedOn: '2026-11-02' })
    expect((await report(on, on)).outputMinor).toBe(1000)
    expect((await report('2026-11-02', '2026-11-02')).sales).toEqual([expect.objectContaining({ code: 'standard', netMinor: 3000, taxMinor: 600 })])
  })

  it('under cash accounting counts a part-paid invoice\'s VAT in proportion to the money received', async () => {
    await set('finance.tax.scheme', 'cash')
    advanceClock(DAY)
    const on = day()
    const { id } = await issued([{ unitMinor: 10000, taxCode: 'standard' }])
    expect((await report(on, on)).sales).toEqual([])
    expect((await json('POST', `/api/invoicing/invoices/${id}/payments`, { amountMinor: 6000, providerAccountId: bank, receivedOn: on, reference: 'HALF' }, second)).status).toBe(200)
    const paid = await report(on, on)
    expect(paid.sales).toEqual([expect.objectContaining({ code: 'standard', netMinor: 5000, taxMinor: 1000 })])
    expect(paid).toMatchObject({ scheme: 'cash', outputMinor: 1000, relief: [] })
    // Credited in full, the half paid is given back, and with it the VAT it carried (IE-16).
    const { lines } = await view(id, second)
    const credited = await json('POST', `/api/invoicing/invoices/${id}/credit`, { lines: [{ lineId: lines[0]!.id, netMinor: 10000 }], expectedTotalMinor: 12000 }, second)
    expect(credited.status, JSON.stringify(credited.body)).toBe(200)
    expect((await json('POST', `/api/invoicing/invoices/${credited.body.creditNoteId}/give-back`, { amountMinor: 6000, method: 'bank-transfer', paidOn: on }, second)).status).toBe(200)
    expect((await report(on, on)).outputMinor).toBe(0)
    await set('finance.tax.scheme', 'standard')
  })

  it('lists a written-off VAT invoice as bad debt relief once six months have passed, until the claim is recorded (V-bad-debt-relief)', async () => {
    const { id } = await issued([{ unitMinor: 10000, taxCode: 'standard' }])
    advanceClock(121 * DAY)
    const reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'invoicing.write-off-reason' AND slug = 'customer-gone'"))[0]!.id
    expect((await json('POST', `/api/invoicing/invoices/${id}/write-off`, { reasonTermId: reason, expectedOutstandingMinor: 12000 }, chair)).status).toBe(200)
    const listed = async () => (await report(day(), day())).relief.filter((r: { invoiceId: string }) => r.invoiceId === id)
    expect(await listed()).toEqual([])
    advanceClock(100 * DAY)
    expect(await listed()).toEqual([expect.objectContaining({ writtenOffMinor: 12000, vatMinor: 2000 })])
    await set('finance.tax.scheme', 'cash')
    expect(await listed()).toEqual([])
    await set('finance.tax.scheme', 'standard')
    const claim = (expectedVatMinor: number, actor = claimer) => json('POST', `/api/invoicing/vat/relief/${id}`, { expectedVatMinor }, actor)
    expect((await claim(2000, reader)).status).toBe(403)
    const differs = await claim(1999)
    expect(differs.body).toMatchObject({ code: 'invoicing.vat.relief-differs', reason: 'The relief shown was £19.99 but £20.00 is due.' })
    const before = (await report(day(), day())).inputMinor
    expect((await claim(2000)).status).toBe(200)
    expect(await listed()).toEqual([])
    expect((await claim(2000)).body.code).toBe('invoicing.vat.no-relief')
    // The VAT goes back from bad debts to Finance's VAT on purchases, and counts as input VAT that day (box 4).
    expect(await rows('SELECT a.system_key AS key, e.amount_minor AS amount FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id JOIN finance_postings p ON p.id = e.posting_id WHERE p.idempotency_key = ? ORDER BY e.amount_minor', `invoicing:relief:${id}`))
      .toEqual([{ key: 'invoicing.bad-debts', amount: -2000 }, { key: 'finance.vat-input', amount: 2000 }])
    expect(await report(day(), day())).toMatchObject({ inputMinor: before + 2000, otherInputMinor: 2000 })
    await set('finance.tax.registered', false)
  })
})

describe('health checks', () => {
  it('finds Debtors in the ledger agreeing with what is outstanding, and names a difference (I-40)', async () => {
    expect((await inContext(() => ledgerAgrees.check())).state).toBe('ok')
    const [open] = await rows<{ id: string }>("SELECT id FROM invoicing_invoices WHERE direction = 'out' AND kind = 'invoice' AND state = 'open' AND allocated_minor < total_minor LIMIT 1")
    await env.DB.prepare('UPDATE invoicing_invoices SET allocated_minor = allocated_minor + 1 WHERE id = ?').bind(open!.id).run()
    const found = await inContext(() => ledgerAgrees.check())
    expect(found.state).toBe('failing')
    expect(found.sentence).toMatch(/^Debtors is £[\d,]+\.\d\d in the ledger but the invoices out outstanding come to £[\d,]+\.\d\d\.$/)
    await env.DB.prepare('UPDATE invoicing_invoices SET allocated_minor = allocated_minor - 1 WHERE id = ?').bind(open!.id).run()
  })

  it('names an export profile with accounts that have entries and no code', async () => {
    const found = await inContext(() => unmappedAccounts.check())
    expect(found.state).toBe('failing')
  })
})
