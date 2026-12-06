// CO-30 to CO-34 (part 8, deal-types-balance and hire-fee-bases): a draft applies the accepted terms to
// the ledger as it stood, a contact agrees or queries it, someone else approves it, and payments that
// reach the balance settle the engagement while overpaying refuses quoting both figures.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock } from '#kit'
import type { Actor } from '#kit'
import { postEntries } from '../../../finance/server/services'
import { call, inContext, keptOff, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'
import settlementsGet from '../../server/api/companies/engagements/[id]/settlements.get'
import settlementsPost from '../../server/api/companies/engagements/[id]/settlements.post'
import proposePost from '../../server/api/companies/engagements/[id]/settlements/[settlement]/propose.post'
import answerPost from '../../server/api/companies/engagements/[id]/settlements/[settlement]/answer.post'
import approvePost from '../../server/api/companies/settlements/[id]/approve.post'
import paymentsPost from '../../server/api/companies/settlements/[id]/payments.post'

const app = server({
  'GET /api/companies/engagements/:id/settlements': settlementsGet,
  'POST /api/companies/engagements/:id/settlements': settlementsPost,
  'POST /api/companies/engagements/:id/settlements/:settlement/propose': proposePost,
  'POST /api/companies/engagements/:id/settlements/:settlement/answer': answerPost,
  'POST /api/companies/settlements/:id/approve': approvePost,
  'POST /api/companies/settlements/:id/payments': paymentsPost,
})

const LATER = Date.UTC(2027, 3, 1, 12)
const preparer = person(['companies.settlement.prepare'])
const approver = person(['companies.settlement.approve', 'companies.settlement.record-payment'], { reassertedAt: LATER })
const HOUR = 3_600_000

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

/** Ticket money tagged with the production: sales, refunds and a booking fee kept, posted at `at`. */
async function takings(productionId: string, money: { sales: number, refunds?: number, fees?: number }, at = NOV_16) {
  setClock(at)
  const post = (kind: 'sale' | 'refund' | 'transfer', account: string, amount: number) => inContext(async () => {
    const unit = createUnit()
    await postEntries(unit.view(), {
      key: newId('test'),
      source: { module: 'box-office', type: 'order', id: newId('ord') },
      kind,
      occurredAt: at,
      entries: [{ account: { key: 'box-office.deferred-ticket-income' }, amountMinor: amount }, { account: { key: account }, amountMinor: -amount, productionId }],
    })
    await unit.commit()
  })
  await post('sale', 'box-office.ticket-income', money.sales)
  if (money.refunds) await post('refund', 'box-office.ticket-income', -money.refunds)
  if (money.fees) await post('transfer', 'box-office.booking-fee-income', money.fees)
}

/** A confirmed engagement for a production with one performance, a contact who receives settlements, and accepted terms. */
async function stage(terms: Record<string, unknown>) {
  setClock(NOV_16)
  const contact = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Contact\', \'self\', 0, 0)', contact.accountId)
  const h = await house(10, { open: false })
  const companyId = newId('cpy')
  const engagementId = newId('cpe')
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Company ${companyId}`)
  await rows('INSERT INTO companies_contacts (id, company_id, account_id, receives, created_at, updated_at) VALUES (?, ?, ?, \'["settlement"]\', 0, 0)', newId('cpc'), companyId, contact.accountId)
  await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', ?, \'Settled up\', \'confirmed\', \'GBP\', 0, 0)', engagementId, companyId, h.productionId)
  const t = { companyShareBp: null, shareBasis: null, guaranteeMinor: null, hireFeeMinor: null, hireFeeBasis: null, ...terms }
  await rows(`INSERT INTO companies_agreements (id, engagement_id, version, deal_type, company_share_bp, share_basis, guarantee_minor, hire_fee_minor, hire_fee_basis, guest_names_due, settle_within, state, created_at)
    VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, '1d', '14d', 'accepted', 0)`, newId('cpa'), engagementId, t.dealType, t.companyShareBp, t.shareBasis, t.guaranteeMinor, t.hireFeeMinor, t.hireFeeBasis)
  return { contact, engagementId, productionId: h.productionId, base: `/api/companies/engagements/${engagementId}/settlements` }
}

async function prepared(s: Awaited<ReturnType<typeof stage>>, body: Record<string, unknown> = {}) {
  setClock(LATER)
  const made = await req(preparer, 'POST', s.base, body)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body as { settlementId: string, balanceMinor: number }
}

const linesOf = (id: string) => rows<{ kind: string, amount_minor: number }>('SELECT kind, amount_minor FROM companies_settlement_lines WHERE settlement_id = ? ORDER BY sort', id)

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  for (const id of ['finance', 'companies']) await setModule(id, true)
  await setModule('invoicing', false)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': ['companies.engagement.view-own', 'companies.settlement.answer'] }) })
})
afterAll(() => {
  setClock(NOV_16)
  setAccessProvider(testAccess)
})

describe('deal types (CO-30, S2 to S4)', () => {
  it('takes a split of the takings net of refunds and fees, rounded down to the penny', async () => {
    const s = await stage({ dealType: 'split', companyShareBp: 3333, shareBasis: 'net-of-fees' })
    await takings(s.productionId, { sales: 10_000, refunds: 1000, fees: 200 })
    const { settlementId, balanceMinor } = await prepared(s)
    expect(await rows('SELECT gross_minor, refunds_minor, fees_minor, basis_minor, balance_minor FROM companies_settlements WHERE id = ?', settlementId))
      .toEqual([{ gross_minor: 10_000, refunds_minor: 1000, fees_minor: 200, basis_minor: 8800, balance_minor: 2933 }])
    expect(balanceMinor).toBe(2933)
  })

  it('keeps fees in the basis for a gross split, and reads the ledger only up to the date asked', async () => {
    const s = await stage({ dealType: 'split', companyShareBp: 7000, shareBasis: 'gross' })
    await takings(s.productionId, { sales: 10_000, refunds: 1000, fees: 200 })
    await takings(s.productionId, { sales: 5000 }, LATER - HOUR)
    expect((await prepared(s, { statementAsOf: LATER - 2 * HOUR })).balanceMinor).toBe(6300)
  })

  it('pays the guarantee, or tops a lower split up to it', async () => {
    const g = await stage({ dealType: 'guarantee', guaranteeMinor: 50_000 })
    expect((await prepared(g)).balanceMinor).toBe(50_000)
    const both = await stage({ dealType: 'guarantee-or-split', companyShareBp: 5000, shareBasis: 'gross', guaranteeMinor: 20_000 })
    await takings(both.productionId, { sales: 30_000 })
    const { settlementId } = await prepared(both)
    expect(await linesOf(settlementId)).toEqual([{ kind: 'company-share', amount_minor: 15_000 }, { kind: 'guarantee-top-up', amount_minor: 5000 }])
  })

  it('prepares an interim settlement before anything is taken: a split owes nothing, a guarantee is all top-up', async () => {
    const split = await stage({ dealType: 'split', companyShareBp: 5000, shareBasis: 'gross' })
    const none = await prepared(split)
    expect(none.balanceMinor).toBe(0)
    expect(await linesOf(none.settlementId)).toEqual([])
    const both = await stage({ dealType: 'guarantee-or-split', companyShareBp: 7000, shareBasis: 'net-of-fees', guaranteeMinor: 60_000 })
    const { settlementId, balanceMinor } = await prepared(both)
    expect(balanceMinor).toBe(60_000)
    expect(await linesOf(settlementId)).toEqual([{ kind: 'guarantee-top-up', amount_minor: 60_000 }])
  })

  it('refuses before the first performance, and with no accepted terms', async () => {
    const s = await stage({ dealType: 'split', companyShareBp: 5000, shareBasis: 'gross' })
    expect((await req(preparer, 'POST', s.base, {})).body.code).toBe('companies.settlement.too-early')
    await rows('UPDATE companies_agreements SET state = \'superseded\' WHERE engagement_id = ?', s.engagementId)
    setClock(LATER)
    expect((await req(preparer, 'POST', s.base, {})).body.code).toBe('companies.settlement.no-agreement')
  })
})

describe('hire fees (CO-31, hire-fee-bases)', () => {
  it('charges flat, per performance and per hour of calls, owed by the company', async () => {
    const flat = await stage({ dealType: 'hire', hireFeeMinor: 25_000, hireFeeBasis: 'flat' })
    expect((await prepared(flat)).balanceMinor).toBe(-25_000)
    const each = await stage({ dealType: 'hire', hireFeeMinor: 10_000, hireFeeBasis: 'per-performance' })
    expect((await prepared(each)).balanceMinor).toBe(-10_000)
    const hourly = await stage({ dealType: 'hire', hireFeeMinor: 2000, hireFeeBasis: 'per-hour' })
    await rows('INSERT INTO companies_calls (id, engagement_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-in\', ?, ?, 0, 0)', newId('cpca'), hourly.engagementId, NOV_16, NOV_16 + 7.5 * HOUR)
    expect((await prepared(hourly)).balanceMinor).toBe(-15_000)
  })

  it('names the hours on the line to two places, not as the raw fraction', async () => {
    const hourly = await stage({ dealType: 'hire', hireFeeMinor: 3000, hireFeeBasis: 'per-hour' })
    await rows('INSERT INTO companies_calls (id, engagement_id, kind, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-in\', ?, ?, 0, 0)', newId('cpca'), hourly.engagementId, NOV_16, NOV_16 + 140 * 60_000)
    const { settlementId } = await prepared(hourly)
    expect(await rows('SELECT label FROM companies_settlement_lines WHERE settlement_id = ? AND kind = \'hire-fee\'', settlementId)).toEqual([{ label: 'Hire fee, 2.33 hours' }])
  })
})

describe('agreeing and approving (CO-32, CO-33, S5 to S7)', () => {
  it('shows contacts only what was proposed; a query goes back, and a new version supersedes', async () => {
    const s = await stage({ dealType: 'guarantee', guaranteeMinor: 40_000 })
    const { settlementId } = await prepared(s)
    expect((await req(s.contact, 'GET', s.base)).body.versions).toEqual([])
    expect((await req(preparer, 'POST', `${s.base}/${settlementId}/propose`, {})).status).toBe(200)
    expect(await rows('SELECT id FROM core_notifications WHERE account_id = ? AND type_key = \'companies.settlement-proposed\'', s.contact.accountId)).toHaveLength(1)
    const seen = (await req(s.contact, 'GET', s.base)).body
    expect(seen).toMatchObject({ canAnswer: true, canPrepare: false, versions: [{ id: settlementId, state: 'proposed', balanceMinor: 40_000 }] })

    expect((await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'queried', balanceMinor: 40_000 })).status).toBe(422)
    expect((await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'queried', note: 'Is the guarantee right?', balanceMinor: 40_000 })).status).toBe(200)
    expect((await req(approver, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor: 40_000 })).body.code).toBe('companies.settlement.wrong-state')

    const again = await prepared(s)
    expect(await rows('SELECT version, state FROM companies_settlements WHERE engagement_id = ? ORDER BY version', s.engagementId)).toEqual([{ version: 1, state: 'superseded' }, { version: 2, state: 'draft' }])
    expect(await rows('UPDATE companies_settlement_lines SET amount_minor = 1 WHERE settlement_id = ?', again.settlementId).catch((e: Error) => e.message)).toMatch(/append-only/)
  })

  it('refuses an answer to figures that have changed, quoting both', async () => {
    const s = await stage({ dealType: 'guarantee', guaranteeMinor: 1000 })
    const { settlementId } = await prepared(s)
    await req(preparer, 'POST', `${s.base}/${settlementId}/propose`, {})
    const wrong = await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'agreed', balanceMinor: 999 })
    expect(wrong.body.code).toBe('companies.settlement.balance-changed')
    expect(wrong.body.reason).toContain('£10.00')
    expect(wrong.body.reason).toContain('£9.99')
  })
})

describe('paying (CO-34, M4, S9)', () => {
  it('settles the engagement once payments reach the balance, refusing more than is outstanding', async () => {
    const s = await stage({ dealType: 'guarantee', guaranteeMinor: 30_000 })
    const { settlementId } = await prepared(s)
    await req(preparer, 'POST', `${s.base}/${settlementId}/propose`, {})
    await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'agreed', balanceMinor: 30_000 })
    expect((await req(preparer, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor: 30_000 })).status).toBe(403)
    expect((await req(approver, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor: 30_000 })).status).toBe(200)

    const pay = `/api/companies/settlements/${settlementId}/payments`
    expect((await req(approver, 'POST', pay, { amountMinor: 10_000, method: 'bank-transfer', reference: 'BACS 1', outstandingMinor: 30_000 })).body).toEqual({ paymentId: expect.any(String), paid: false })
    const over = await req(approver, 'POST', pay, { amountMinor: 25_000, method: 'cheque', outstandingMinor: 20_000 })
    expect(over.body.code).toBe('companies.settlement.overpaid')
    expect(over.body.reason).toBe('£250.00 is more than the £200.00 outstanding.')
    expect((await req(approver, 'POST', pay, { amountMinor: 20_000, method: 'cheque', outstandingMinor: 20_000 })).body.paid).toBe(true)
    expect(await rows('SELECT state FROM companies_settlements WHERE id = ?', settlementId)).toEqual([{ state: 'paid' }])
    expect(await rows('SELECT state FROM companies_engagements WHERE id = ?', s.engagementId)).toEqual([{ state: 'settled' }])
    expect(await rows('SELECT count(*) AS n FROM finance_postings WHERE source_id = ? AND kind = \'payout\'', settlementId)).toEqual([{ n: 2 }])
  })

  it('makes a zero balance paid on approval', async () => {
    const s = await stage({ dealType: 'none' })
    const { settlementId } = await prepared(s)
    await req(preparer, 'POST', `${s.base}/${settlementId}/propose`, {})
    await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'agreed', balanceMinor: 0 })
    expect((await req(approver, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor: 0 })).status).toBe(200)
    expect(await rows('SELECT state FROM companies_settlements WHERE id = ?', settlementId)).toEqual([{ state: 'paid' }])
  })
})

describe('charges from other modules (CO-44, S2)', () => {
  it('charges a production loan\'s kit hire once, owed by the company, and not on another engagement', async () => {
    await setModule('inventory', true)
    const s = await stage({ dealType: 'none' })
    const department = newId('kdp')
    await rows('INSERT INTO inventory_departments (id, name, tag_prefix, lends_to, created_at, updated_at) VALUES (?, ?, ?, \'productions\', 0, 0)', department, `Wardrobe ${department}`, Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join(''))
    const loan = async (state: string, fee: number) => rows(`INSERT INTO inventory_loans (id, department_id, kind, state, production_id, responsible_account_id, starts_at, due_back_on, due_back_at, hire_fee_minor, cancel_reason, created_at, updated_at)
      VALUES (?, ?, 'production', ?, ?, 'acc_kit', ?, '2026-11-20', ?, ?, ?, 0, 0)`, newId('kln'), department, state, s.productionId, NOV_16, NOV_16 + 4 * 24 * HOUR, fee, state === 'cancelled' ? 'Not needed' : null)
    await loan('approved', 7500)
    await loan('cancelled', 2000)
    await loan('returned', 0)

    const { settlementId, balanceMinor } = await prepared(s)
    expect(await rows('SELECT kind, label, amount_minor FROM companies_settlement_lines WHERE settlement_id = ? ORDER BY sort', settlementId))
      .toEqual([{ kind: 'charge', label: `Kit hire from Wardrobe ${department}`, amount_minor: -7500 }])
    expect(balanceMinor).toBe(-7500)

    // Only once the first engagement is called off can the production have another; the charge stays with the first.
    await rows('UPDATE companies_engagements SET state = \'cancelled\', cancel_reason = \'Called off\' WHERE id = ?', s.engagementId)
    const other = newId('cpe')
    await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) SELECT ?, company_id, kind, production_id, \'Second\', \'confirmed\', currency, 0, 0 FROM companies_engagements WHERE id = ?', other, s.engagementId)
    await rows('INSERT INTO companies_agreements (id, engagement_id, version, deal_type, guest_names_due, settle_within, state, created_at) VALUES (?, ?, 1, \'none\', \'1d\', \'14d\', \'accepted\', 0)', newId('cpa'), other)
    const second = await prepared({ ...s, engagementId: other, base: `/api/companies/engagements/${other}/settlements` })
    expect(await linesOf(second.settlementId)).toEqual([])
  })
})

describe('correcting (CO-36, S10)', () => {
  const approve = async (s: Awaited<ReturnType<typeof stage>>, settlementId: string, balanceMinor: number) => {
    await req(preparer, 'POST', `${s.base}/${settlementId}/propose`, {})
    await req(s.contact, 'POST', `${s.base}/${settlementId}/answer`, { answer: 'agreed', balanceMinor })
    expect((await req(approver, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor })).status).toBe(200)
  }
  const pay = (id: string, amountMinor: number, outstandingMinor: number) => req(approver, 'POST', `/api/companies/settlements/${id}/payments`, { amountMinor, method: 'bank-transfer', reference: 'BACS', outstandingMinor })
  const postings = (ids: string[]) => rows<{ source_id: string, kind: string, account: string, n: number }>(`SELECT p.source_id, p.kind, a.system_key AS account, sum(e.amount_minor) AS n
    FROM finance_postings p JOIN finance_entries e ON e.posting_id = p.id JOIN finance_accounts a ON a.id = e.account_id
    WHERE p.source_id IN (SELECT value FROM json_each(?)) AND p.kind <> 'payout' GROUP BY p.id, a.system_key ORDER BY p.posted_at, p.reverses_id IS NOT NULL, a.system_key`, JSON.stringify(ids))

  it('reverses the old posting and posts the new, the payments made counting towards it (correction-reverses)', async () => {
    const s = await stage({ dealType: 'guarantee', guaranteeMinor: 30_000 })
    const first = (await prepared(s)).settlementId
    await approve(s, first, 30_000)
    expect((await pay(first, 10_000, 30_000)).status).toBe(200)
    expect((await req(preparer, 'POST', s.base, {})).body.code).toBe('companies.settlement.final')

    const second = (await prepared(s, { correctionReason: 'The guarantee was agreed lower', adjustments: [{ label: 'Agreed reduction', amountMinor: -5000 }] })).settlementId
    const page = (await req(approver, 'GET', s.base)).body
    expect(page.versions.map((v: { version: number, state: string, corrects: number | null }) => [v.version, v.state, v.corrects])).toEqual([[2, 'draft', 1], [1, 'superseded', null]])
    await approve(s, second, 25_000)

    const ledger = await postings([first, second])
    expect(ledger.filter(r => r.source_id === first).map(r => [r.kind, r.account, r.n])).toEqual([
      ['recognition', 'companies.company-share', 30_000], ['recognition', 'companies.payable', -30_000],
      ['correction', 'companies.company-share', -30_000], ['correction', 'companies.payable', 30_000],
    ])
    const net = new Map<string, number>()
    for (const r of ledger) net.set(r.account, (net.get(r.account) ?? 0) + r.n)
    expect(Object.fromEntries(net)).toEqual(Object.fromEntries(ledger.filter(r => r.source_id === second).map(r => [r.account, r.n])))

    const live = (await req(approver, 'GET', s.base)).body.versions[0]
    expect(live).toMatchObject({ version: 2, state: 'approved', outstandingMinor: 15_000, paysOut: true, payments: [{ amountMinor: 10_000 }] })
    expect((await pay(second, 15_000, 15_000)).body.paid).toBe(true)
    expect(await rows('SELECT state FROM companies_engagements WHERE id = ?', s.engagementId)).toEqual([{ state: 'settled' }])
  })

  it('reopens a settled engagement, and the company pays back what it was overpaid', async () => {
    const s = await stage({ dealType: 'guarantee', guaranteeMinor: 30_000 })
    const first = (await prepared(s)).settlementId
    await approve(s, first, 30_000)
    expect((await pay(first, 30_000, 30_000)).body.paid).toBe(true)
    const second = (await prepared(s, { correctionReason: 'Overpaid', adjustments: [{ label: 'Overpaid', amountMinor: -5000 }] })).settlementId
    expect(await rows('SELECT state FROM companies_engagements WHERE id = ?', s.engagementId)).toEqual([{ state: 'completed' }])
    await approve(s, second, 25_000)
    expect((await req(approver, 'GET', s.base)).body.versions[0]).toMatchObject({ outstandingMinor: 5000, paysOut: false })
    const back = await pay(second, 5000, 5000)
    expect(back.body.paid).toBe(true)
    expect(await rows('SELECT direction FROM companies_settlement_payments WHERE id = ?', back.body.paymentId)).toEqual([{ direction: 'in' }])
    expect(await rows('SELECT state FROM companies_engagements WHERE id = ?', s.engagementId)).toEqual([{ state: 'settled' }])
  })

  it.skipIf(keptOff('invoicing'))('with Invoices on, withdraws an approved version whose document is not issued yet, and leaves an issued one to be credited', async () => {
    await setModule('invoicing', true)
    try {
      const s = await stage({ dealType: 'guarantee', guaranteeMinor: 30_000 })
      const first = (await prepared(s)).settlementId
      await approve(s, first, 30_000)
      const second = (await prepared(s, { correctionReason: 'The guarantee was agreed lower', adjustments: [{ label: 'Agreed reduction', amountMinor: -5000 }] })).settlementId
      expect(await rows('SELECT state FROM companies_settlements WHERE id = ?', first)).toEqual([{ state: 'superseded' }])
      const withdrawn = await rows<{ payload: string }>('SELECT payload FROM core_events WHERE name = \'companies.settlement.withdrawn\' AND record_id = ?', first)
      expect(withdrawn.map(e => JSON.parse(e.payload))).toEqual([{ settlementId: first }])
      expect((await req(approver, 'GET', s.base)).body.versions.map((v: { version: number, invoiced: boolean }) => [v.version, v.invoiced])).toEqual([[2, false], [1, false]])

      await approve(s, second, 25_000)
      await rows('UPDATE companies_settlements SET invoice_ref = ? WHERE id = ?', newId('inv'), second)
      expect((await req(approver, 'GET', s.base)).body.versions[0]).toMatchObject({ version: 2, invoiced: true })
      expect((await req(preparer, 'POST', s.base, { correctionReason: 'Wrong again' })).body.code).toBe('companies.settlement.invoiced')
      expect(await rows('SELECT name FROM core_events WHERE name = \'companies.settlement.withdrawn\' AND record_id = ?', second)).toEqual([])
    }
    finally {
      await setModule('invoicing', false)
    }
  })
})
