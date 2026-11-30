// CO-35 (rules M2, M3, E5): a deposit taken through Payments into deposits held, part kept by the
// approved settlement and the rest given back by a refund, or kept whole when the engagement is cancelled.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock } from '#kit'
import type { Actor } from '#kit'
import { approveRefund, confirmRefund } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'
import depositGet from '../../server/api/companies/engagements/[id]/deposit.get'
import depositPost from '../../server/api/companies/engagements/[id]/deposit.post'
import closePost from '../../server/api/companies/engagements/[id]/deposit/close.post'
import settlementsPost from '../../server/api/companies/engagements/[id]/settlements.post'
import proposePost from '../../server/api/companies/engagements/[id]/settlements/[settlement]/propose.post'
import answerPost from '../../server/api/companies/engagements/[id]/settlements/[settlement]/answer.post'
import approvePost from '../../server/api/companies/settlements/[id]/approve.post'

const app = server({
  'GET /api/companies/engagements/:id/deposit': depositGet,
  'POST /api/companies/engagements/:id/deposit': depositPost,
  'POST /api/companies/engagements/:id/deposit/close': closePost,
  'POST /api/companies/engagements/:id/settlements': settlementsPost,
  'POST /api/companies/engagements/:id/settlements/:settlement/propose': proposePost,
  'POST /api/companies/engagements/:id/settlements/:settlement/answer': answerPost,
  'POST /api/companies/settlements/:id/approve': approvePost,
})

const LATER = Date.UTC(2027, 3, 1, 12)
const BANK = 'ppa_deposit_bank'
const manager = person(['companies.deposit.manage', 'companies.settlement.prepare'], { reassertedAt: LATER })
const approver = person(['companies.settlement.approve'], { reassertedAt: LATER })
const refunder = person([])

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

/** A confirmed hire with a flat fee, its first performance started, and a deposit of 50.00 due. */
async function stage() {
  setClock(NOV_16)
  const contact = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Contact\', \'self\', 0, 0)', contact.accountId)
  const h = await house(10, { open: false })
  const companyId = newId('cpy')
  const engagementId = newId('cpe')
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Hirer ${companyId}`)
  await rows('INSERT INTO companies_contacts (id, company_id, account_id, receives, created_at, updated_at) VALUES (?, ?, ?, \'["settlement"]\', 0, 0)', newId('cpc'), companyId, contact.accountId)
  await rows(`INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, deposit_minor, deposit_state, created_at, updated_at)
    VALUES (?, ?, 'hire', ?, 'Hired out', 'confirmed', 'GBP', 5000, 'due', 0, 0)`, engagementId, companyId, h.productionId)
  await rows(`INSERT INTO companies_agreements (id, engagement_id, version, deal_type, hire_fee_minor, hire_fee_basis, deposit_minor, guest_names_due, settle_within, state, created_at)
    VALUES (?, ?, 1, 'hire', 20000, 'flat', 5000, '1d', '14d', 'accepted', 0)`, newId('cpa'), engagementId)
  const base = `/api/companies/engagements/${engagementId}`
  return { contact, engagementId, base, deposit: async () => (await rows<{ deposit_state: string }>('SELECT deposit_state FROM companies_engagements WHERE id = ?', engagementId))[0]!.deposit_state }
}

const take = (base: string, amountMinor = 5000) => req(manager, 'POST', `${base}/deposit`, { amountMinor, providerAccountId: BANK, receivedOn: '2026-11-16', reference: 'BACS DEP' })
const held = async (engagementId: string) => (await rows<{ n: number | null }>(`SELECT sum(e.amount_minor) AS n FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id
  WHERE a.system_key = 'companies.deposits-held' AND e.production_id = (SELECT production_id FROM companies_engagements WHERE id = ?)`, engagementId))[0]!.n

async function approved(s: Awaited<ReturnType<typeof stage>>, depositKeptMinor: number, correctionReason?: string) {
  setClock(LATER)
  const { settlementId } = (await req(manager, 'POST', `${s.base}/settlements`, { depositKeptMinor, correctionReason })).body
  await req(manager, 'POST', `${s.base}/settlements/${settlementId}/propose`, {})
  await req(s.contact, 'POST', `${s.base}/settlements/${settlementId}/answer`, { answer: 'agreed', balanceMinor: -20000 })
  expect((await req(approver, 'POST', `/api/companies/settlements/${settlementId}/approve`, { balanceMinor: -20000 })).status).toBe(200)
  return settlementId as string
}

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  for (const id of ['finance', 'companies']) await setModule(id, true)
  await setModule('invoicing', false)
  await rows('INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, \'other\', \'Bank transfer\', \'["desk"]\', \'live\', 1, 0, 0)', BANK)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': ['companies.engagement.view-own', 'companies.settlement.answer'] }) })
})
afterAll(() => {
  setClock(NOV_16)
  setAccessProvider(testAccess)
})

describe('taking a deposit (M2)', () => {
  it('holds the agreed amount once, refusing another figure or a second payment', async () => {
    const s = await stage()
    expect((await req(manager, 'GET', `${s.base}/deposit`)).body).toMatchObject({ state: 'due', amountMinor: 5000, canTake: true, accounts: [{ id: BANK, label: 'Bank transfer' }] })
    expect((await take(s.base, 4000)).body.code).toBe('companies.settlement.balance-changed')
    expect((await req(person(['companies.settlement.view']), 'POST', `${s.base}/deposit`, { amountMinor: 5000, providerAccountId: BANK, receivedOn: '2026-11-16', reference: 'X' })).status).toBe(403)
    expect((await take(s.base)).status).toBe(200)
    expect(await s.deposit()).toBe('held')
    expect((await take(s.base)).body.code).toBe('companies.deposit.not-due')
    expect(await held(s.engagementId)).toBe(-5000)
  })
})

describe('giving it back (M3)', () => {
  it('waits for the approved settlement, keeps what it says, and gives the rest back as a refund', async () => {
    const s = await stage()
    await take(s.base)
    expect((await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'return', returnMinor: 5000 })).body.code).toBe('companies.deposit.not-ready')
    setClock(LATER)
    expect((await req(manager, 'POST', `${s.base}/settlements`, { depositKeptMinor: 6000 })).body.code).toBe('companies.settlement.keep-too-much')
    const settlementId = await approved(s, 1500)
    expect(await rows('SELECT kind, amount_minor FROM companies_settlement_lines WHERE settlement_id = ? ORDER BY sort', settlementId)).toEqual([{ kind: 'hire-fee', amount_minor: -20000 }, { kind: 'deposit-kept', amount_minor: -1500 }])
    expect((await req(manager, 'GET', `${s.base}/deposit`)).body).toMatchObject({ state: 'held', keptMinor: 1500, returnMinor: 3500, canReturn: true, canKeep: false })

    expect((await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'return', returnMinor: 5000 })).body.code).toBe('companies.settlement.balance-changed')
    expect((await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'keep', returnMinor: 0 })).body.code).toBe('companies.deposit.keep-on-settlement')
    const { refundId } = (await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'return', returnMinor: 3500 })).body
    expect((await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'return', returnMinor: 3500 })).body.code).toBe('companies.deposit.returning')
    expect((await req(manager, 'GET', `${s.base}/deposit`)).body).toMatchObject({ returning: { amountMinor: 3500 }, canReturn: false })

    await inContext(async () => {
      const unit = createUnit()
      await approveRefund(unit.view(), refundId, refunder.accountId!)
      await unit.commit()
      const handBack = createUnit()
      await confirmRefund(handBack.view(), refundId, refunder.accountId!)
      await handBack.commit()
    })
    expect(await s.deposit()).toBe('part-kept')
    expect(await held(s.engagementId)).toBe(0)
  })

  it('closes a deposit the settlement keeps whole on approval', async () => {
    const s = await stage()
    await take(s.base)
    await approved(s, 5000)
    expect(await s.deposit()).toBe('kept')
    expect(await held(s.engagementId)).toBe(0)
  })
})

describe('correcting what was kept (S10)', () => {
  it('may change it while nothing has gone back, and holds the rest again', async () => {
    const s = await stage()
    await take(s.base)
    await approved(s, 5000)
    expect(await s.deposit()).toBe('kept')
    await approved(s, 2000, 'Kept too much')
    expect(await s.deposit()).toBe('held')
    expect(await held(s.engagementId)).toBe(-3000)
    expect((await req(manager, 'GET', `${s.base}/deposit`)).body).toMatchObject({ keptMinor: 2000, returnMinor: 3000 })
    await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'return', returnMinor: 3000 })
    expect((await req(manager, 'POST', `${s.base}/settlements`, { depositKeptMinor: 1000, correctionReason: 'Again' })).body.code).toBe('companies.settlement.keep-fixed')
  })
})

describe('a cancelled engagement (E5)', () => {
  it('keeps the whole deposit as other income', async () => {
    const s = await stage()
    await take(s.base)
    await rows('UPDATE companies_engagements SET state = \'cancelled\', cancel_reason = \'Called off\' WHERE id = ?', s.engagementId)
    expect((await req(manager, 'GET', `${s.base}/deposit`)).body).toMatchObject({ canReturn: true, canKeep: true, returnMinor: 5000 })
    expect((await req(manager, 'POST', `${s.base}/deposit/close`, { action: 'keep', returnMinor: 0 })).status).toBe(200)
    expect(await s.deposit()).toBe('kept')
    expect(await held(s.engagementId)).toBe(0)
    expect(await rows(`SELECT e.amount_minor FROM finance_entries e JOIN finance_accounts a ON a.id = e.account_id JOIN finance_postings p ON p.id = e.posting_id
      WHERE a.system_key = 'companies.other-income' AND p.source_id = ?`, s.engagementId)).toEqual([{ amount_minor: -5000 }])
  })
})
