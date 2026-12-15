// Funding awards (BC-38, part 3, "The award"): drafted from an expense line of an approved budget for a
// company's production, offered with a day to answer by, the company's answer recorded; accepted, it
// counts as committed on its line, keeps the budget open, and closes once its last day to claim passes.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { setAccessProvider } from '#kit/access'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, keptOff, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { identityAccess } from '../../../core/server/identity/access'
import { ensureSystemAccounts } from '../../../finance/server/services'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { ensureModuleDefaults } from '../../../core/server/identity/defaults'
import seed from '../../server/listeners/categories'
import sweep from '../../server/tasks/sweep-requests'
import budgetsPost from '../../server/api/budgets/budgets/index.post'
import budgetGet from '../../server/api/budgets/budgets/[id].get'
import proposePost from '../../server/api/budgets/budgets/[id]/propose.post'
import approvePost from '../../server/api/budgets/budgets/[id]/approve.post'
import closePost from '../../server/api/budgets/budgets/[id]/close.post'
import linesPost from '../../server/api/budgets/budgets/[id]/lines.post'
import awardsGet from '../../server/api/budgets/awards/index.get'
import awardsPost from '../../server/api/budgets/awards/index.post'
import awardGet from '../../server/api/budgets/awards/[id]/index.get'
import awardPut from '../../server/api/budgets/awards/[id]/index.put'
import awardDelete from '../../server/api/budgets/awards/[id]/index.delete'
import stepPost from '../../server/api/budgets/awards/[id]/step.post'
import toPayGet from '../../server/api/budgets/to-pay/index.get'
import voidPost from '../../server/api/budgets/claims/[id]/void.post'
import disbursementsPost from '../../../payments/server/api/payments/disbursements/index.post'
import fundingGet from '../../server/api/budgets/funding/index.get'
import fundingOneGet from '../../server/api/budgets/funding/[id]/index.get'
import answerPost from '../../server/api/budgets/funding/[id]/answer.post'
import fundingClaimsPost from '../../server/api/budgets/funding/[id]/claims.post'
import claimGet from '../../server/api/budgets/claims/[id].get'
import itemsPost from '../../server/api/budgets/claims/[id]/items/index.post'
import receiptsPost from '../../server/api/budgets/claims/[id]/items/[itemId]/receipts/index.post'
import submitPost from '../../server/api/budgets/claims/[id]/submit.post'
import claimApprovePost from '../../server/api/budgets/claims/[id]/approve.post'
import settlementsGet from '../../../companies/server/api/companies/engagements/[id]/settlements.get'
import companyMerged from '../../server/listeners/company-merged'

const handle = server({
  'POST /api/budgets/budgets': budgetsPost,
  'GET /api/budgets/budgets/:id': budgetGet,
  'POST /api/budgets/budgets/:id/propose': proposePost,
  'POST /api/budgets/budgets/:id/approve': approvePost,
  'POST /api/budgets/budgets/:id/close': closePost,
  'POST /api/budgets/budgets/:id/lines': linesPost,
  'GET /api/budgets/awards': awardsGet,
  'POST /api/budgets/awards': awardsPost,
  'GET /api/budgets/awards/:id': awardGet,
  'PUT /api/budgets/awards/:id': awardPut,
  'DELETE /api/budgets/awards/:id': awardDelete,
  'POST /api/budgets/awards/:id/step': stepPost,
  'GET /api/companies/engagements/:id/settlements': settlementsGet,
  'GET /api/budgets/to-pay': toPayGet,
  'GET /api/budgets/funding': fundingGet,
  'GET /api/budgets/funding/:id': fundingOneGet,
  'POST /api/budgets/funding/:id/answer': answerPost,
  'POST /api/budgets/funding/:id/claims': fundingClaimsPost,
  'GET /api/budgets/claims/:id': claimGet,
  'POST /api/budgets/claims/:id/items': itemsPost,
  'POST /api/budgets/claims/:id/items/:itemId/receipts': receiptsPost,
  'POST /api/budgets/claims/:id/submit': submitPost,
  'POST /api/budgets/claims/:id/approve': claimApprovePost,
  'POST /api/budgets/claims/:id/void': voidPost,
  'POST /api/payments/disbursements': disbursementsPost,
})

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const MANAGE = ['budgets.budget.view', 'budgets.budget.manage', 'budgets.budget.approve', 'budgets.category.manage', 'budgets.award.manage']
type Actor = ReturnType<typeof person>

async function req<T = any>(method: string, path: string, body: unknown, actor: Actor): Promise<{ status: number, body: T }> {
  const headers = method === 'GET' ? {} : { 'idempotency-key': newId('req') }
  const response = await call(handle, method, path, { actor, body, headers })
  return { status: response.status, body: await response.json() as T }
}
async function ok<T = any>(method: string, path: string, body: unknown, actor: Actor): Promise<T> {
  const r = await req<T>(method, path, body, actor)
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
async function account(name: string, abilities: string[]): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(id, name, NOV_29, NOV_29).run()
  const roleId = newId('rol')
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Test role', 0, 1, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOV_29).run()
  for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
  await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOV_29 - 1000, NOV_29 - 1000).run()
  return person([], { accountId: id, reassertedAt: NOV_29 })
}

let manager: Actor
let treasurer: Actor
let payer: Actor
let production = ''
let company = ''
let n = 0
async function approvedBudget(): Promise<{ budgetId: string, lineId: string }> {
  const { budgetId } = await ok('POST', '/api/budgets/budgets', { scope: 'general', name: `Festival ${++n}` }, manager)
  const categoryId = (await rows<{ id: string }>("SELECT id FROM budgets_categories WHERE slug = 'set'"))[0]!.id
  const { lineId } = await ok('POST', `/api/budgets/budgets/${budgetId}/lines`, { name: 'Bursaries', kind: 'expense', categoryId, amountMinor: 100_000 }, manager)
  await ok('POST', `/api/budgets/budgets/${budgetId}/propose`, {}, manager)
  await ok('POST', `/api/budgets/budgets/${budgetId}/approve`, {}, treasurer)
  return { budgetId, lineId }
}
const fields = (lineId: string, over: Record<string, unknown> = {}) => ({
  productionId: production, companyId: company, lineId, title: 'Bursary for StuFF 2027', amountMinor: 30_000, paidAs: 'receipts', conditions: 'Set and props only', claimBy: '2027-03-31', ...over,
})
const figures = async (budgetId: string, lineId: string) => (await ok('GET', `/api/budgets/budgets/${budgetId}`, undefined, manager)).lines.find((l: { id: string }) => l.id === lineId).figures
const committed = async (budgetId: string, lineId: string) => (await figures(budgetId, lineId)).committedMinor
const step = (id: string, to: string, note: string | null = null) => req('POST', `/api/budgets/awards/${id}/step`, { step: to, note }, manager)

afterAll(() => setAccessProvider(testAccess))
beforeEach(() => resetRateLimits())
beforeAll(async () => {
  setAccessProvider({ ...identityAccess, actor: testAccess.actor })
  setClock(NOV_29)
  for (const id of ['finance', 'payments', 'budgets', 'companies']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await ensureSystemAccounts(unit.view(), 'budgets')
    await seed({ payload: { moduleId: 'budgets' } } as any, unit.view())
    await unit.commit()
    await ensureVocabularies('core')
    await ensureModuleDefaults('budgets', 'acc_testenabler')
  })
  manager = await account('Mo Manager', MANAGE)
  treasurer = await account('Tara Treasurer', [...MANAGE, 'budgets.claim.approve-any'])
  payer = await account('Pat Payer', ['budgets.claim.pay', 'payments.disbursement.record'])
  production = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, 'visiting', 'Visiting Act', 'visiting', 'published', 1, 1, 0, 0, ?)").bind(production, NOV_29).run()
  company = newId('com')
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', company, 'Lantern Theatre Company')
})

describe('BC-38: drafting and offering an award', () => {
  it.skipIf(keptOff('companies'))('drafts from a spending line of an approved budget, for a company that is there', async () => {
    const { lineId } = await approvedBudget()
    const choices = await ok('GET', '/api/budgets/awards', undefined, manager)
    expect(choices.companies).toEqual([{ id: company, title: 'Lantern Theatre Company' }])
    expect(choices.lines.map((l: { id: string }) => l.id)).toContain(lineId)
    expect((await req('POST', '/api/budgets/awards', fields(lineId, { companyId: 'com_missing' }), manager)).body.code).toBe('core.not-found')
    expect((await req('POST', '/api/budgets/awards', fields(lineId, { claimBy: '2026-11-01' }), manager)).body.code).toBe('budgets.award.claim-by')
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId), manager)
    expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award).toMatchObject({ state: 'draft', companyName: 'Lantern Theatre Company', productionTitle: 'Visiting Act', lineName: 'Bursaries', amountMinor: 30_000 })
    expect((await req('PUT', `/api/budgets/awards/${awardId}`, fields(lineId, { amountMinor: 25_000 }), manager)).status).toBe(200)
    expect((await req('GET', '/api/budgets/awards', undefined, person(['budgets.budget.view']))).status).toBe(403)
  })

  it.skipIf(keptOff('companies'))('offers with a day to answer by, fixes the terms, and is withdrawn only with a note', async () => {
    const { lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId), manager)
    expect((await step(awardId, 'offer')).status).toBe(200)
    expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award).toMatchObject({ state: 'offered', respondBy: '2026-12-13' })
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'budgets.award.offered'")).not.toHaveLength(0)
    expect((await req('PUT', `/api/budgets/awards/${awardId}`, fields(lineId), manager)).body.code).toBe('budgets.award.offered')
    expect((await req('DELETE', `/api/budgets/awards/${awardId}`, {}, manager)).body.code).toBe('budgets.award.offered')
    expect((await step(awardId, 'withdraw')).body.code).toBe('budgets.award.note-needed')
    expect((await step(awardId, 'withdraw', 'The company pulled out')).status).toBe(200)
    expect((await step(awardId, 'accept')).body.code).toBe('budgets.award.wrong-state')
  })
})

describe('BC-38: an accepted award is committed', () => {
  it.skipIf(keptOff('companies'))('counts on its line once accepted, keeps the budget open, and closes after its last day to claim', async () => {
    const { budgetId, lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId), manager)
    await step(awardId, 'offer')
    expect(await committed(budgetId, lineId)).toBe(0)
    expect((await step(awardId, 'accept', 'Accepted by email from their producer')).status).toBe(200)
    expect(await committed(budgetId, lineId)).toBe(30_000)
    expect((await req('POST', `/api/budgets/budgets/${budgetId}/close`, {}, manager)).body.code).toBe('budgets.budget.open-awards')
    setClock(Date.UTC(2027, 3, 1, 12))
    await inContext(async () => {
      const unit = createUnit()
      await sweep(unit.view())
      await unit.commit()
    })
    setClock(NOV_29)
    expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.state).toBe('closed')
    expect(await committed(budgetId, lineId)).toBe(0)
    expect(await rows("SELECT action FROM core_audit WHERE record_type = 'budgets.award' AND record_id = ? ORDER BY at", awardId)).toEqual([{ action: 'create' }, { action: 'state' }, { action: 'state' }, { action: 'state' }])
  })

  it.skipIf(keptOff('companies'))('records a decline, and deletes a draft', async () => {
    const { lineId } = await approvedBudget()
    const declined = (await ok('POST', '/api/budgets/awards', fields(lineId), manager)).awardId
    await step(declined, 'offer')
    expect((await step(declined, 'decline', 'They have other funding')).status).toBe(200)
    expect((await ok('GET', `/api/budgets/awards/${declined}`, undefined, manager)).award).toMatchObject({ state: 'declined', note: 'They have other funding' })
    const draft = (await ok('POST', '/api/budgets/awards', fields(lineId), manager)).awardId
    expect((await req('DELETE', `/api/budgets/awards/${draft}`, {}, manager)).status).toBe(200)
    expect(await rows('SELECT 1 FROM budgets_awards WHERE id = ?', draft)).toHaveLength(0)
  })
})

describe('BC-41: awards on the company\'s settlement', () => {
  it.skipIf(keptOff('companies'))('notes each live award for the engagement\'s company and production, and leaves drafts and declined ones out', async () => {
    const { lineId } = await approvedBudget()
    const engagementId = newId('eng')
    await rows("INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, 'visiting', ?, 'Visiting Act', 'confirmed', 'GBP', 0, 0)", engagementId, company, production)
    const viewer = await account('Cal Companies', ['companies.settlement.view'])
    const notes = async () => (await ok('GET', `/api/companies/engagements/${engagementId}/settlements`, undefined, viewer)).notes
    const before = (await notes()).length
    const accepted = (await ok('POST', '/api/budgets/awards', fields(lineId, { title: 'Set bursary' }), manager)).awardId
    await step(accepted, 'offer')
    await step(accepted, 'accept', 'Accepted by email')
    const declined = (await ok('POST', '/api/budgets/awards', fields(lineId, { title: 'Touring grant' }), manager)).awardId
    await step(declined, 'offer')
    await step(declined, 'decline', 'Not needed')
    await ok('POST', '/api/budgets/awards', fields(lineId, { title: 'Still a draft' }), manager)
    const now = await notes()
    expect(now).toHaveLength(before + 1)
    expect(now.at(-1)).toEqual({ label: 'Set bursary, accepted', amountMinor: 30_000, currency: 'GBP', link: `/console/budgets/awards/${accepted}` })
    await rows('UPDATE budgets_awards SET claimed_minor = 12000 WHERE id = ?', accepted)
    expect((await notes()).at(-1).label).toBe('Set bursary, accepted, £120.00 claimed')
  })
})

describe('BC-40: a lump sum paid as one claim', () => {
  const claimOf = async (awardId: string) => (await rows<{ id: string, number: string | null, claimant_id: string | null, state: string, approved_minor: number, expense_posting_id: string | null }>(
    'SELECT id, number, claimant_id, state, approved_minor, expense_posting_id FROM budgets_claims WHERE award_id = ?', awardId))
  async function acceptedLumpSum(): Promise<{ budgetId: string, lineId: string, awardId: string }> {
    const { budgetId, lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId, { paidAs: 'lump-sum', title: 'Touring grant' }), manager)
    await step(awardId, 'offer')
    expect((await step(awardId, 'accept', 'Accepted by letter')).status).toBe(200)
    return { budgetId, lineId, awardId }
  }

  it.skipIf(keptOff('companies'))('claims the whole sum on acceptance, approved and owed to the company, spent on the line rather than committed', async () => {
    const { budgetId, lineId, awardId } = await acceptedLumpSum()
    const [claim, ...more] = await claimOf(awardId)
    expect(more).toEqual([])
    expect(claim).toMatchObject({ claimant_id: null, state: 'approved', approved_minor: 30_000 })
    expect(claim!.number).toMatch(/^\d{4}-\d{4}$/)
    expect(claim!.expense_posting_id).not.toBeNull()
    expect(await figures(budgetId, lineId)).toMatchObject({ committedMinor: 0, actualMinor: 30_000 })
    const shown = await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)
    expect(shown.award.claimedMinor).toBe(30_000)
    expect(shown.claims).toEqual([{ id: claim!.id, number: claim!.number, title: 'Touring grant', state: 'approved', totalMinor: 30_000, approvedMinor: 30_000, paidMinor: 0, claimantId: null }])
    const owed = (await ok('GET', '/api/budgets/to-pay', undefined, payer)).claims.find((c: { id: string }) => c.id === claim!.id)
    expect(owed).toMatchObject({ claimant: 'Lantern Theatre Company', owedMinor: 30_000, awardId })
  })

  it.skipIf(keptOff('companies') || keptOff('payments'))('closes the award once its claim is paid in full', async () => {
    const { awardId } = await acceptedLumpSum()
    const [claim] = await claimOf(awardId)
    const paid = await req('POST', '/api/payments/disbursements', { owner: 'budgets', parts: [{ record: claim!.id, amountMinor: 30_000 }], method: 'bank-transfer', paidOn: '2026-11-29', reference: 'GRANT' }, payer)
    expect(paid.status, JSON.stringify(paid.body)).toBe(200)
    expect((await claimOf(awardId))[0]!.state).toBe('paid')
    expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.state).toBe('closed')
  })

  it.skipIf(keptOff('companies'))('gives the sum back to the award when its claim is voided, so it counts as committed again', async () => {
    const { budgetId, lineId, awardId } = await acceptedLumpSum()
    const [claim] = await claimOf(awardId)
    expect((await req('POST', `/api/budgets/claims/${claim!.id}/void`, { version: 0, note: 'Paid by the parent body instead' }, treasurer)).status).toBe(200)
    expect(await figures(budgetId, lineId)).toMatchObject({ committedMinor: 30_000, actualMinor: 0 })
    expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award).toMatchObject({ state: 'accepted', claimedMinor: 0 })
  })
})

describe('BC-39: the company\'s contacts answer an offer', () => {
  let contact: Actor
  let stranger: Actor
  beforeAll(async () => {
    contact = await account('Lee Lantern', [])
    stranger = await account('Sam Stranger', [])
    await rows('INSERT INTO companies_contacts (id, company_id, account_id, created_at, updated_at) VALUES (?, ?, ?, 0, 0)', newId('cpc'), company, contact.accountId)
  })
  const told = async (awardId: string) => rows<{ account_id: string }>("SELECT account_id FROM core_notifications WHERE type_key = 'budgets.award-offered' AND subject_id = ?", awardId)

  it.skipIf(keptOff('companies'))('tells the contacts of an offer, shows it to them and to nobody else, and never shows a draft', async () => {
    const { lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId, { title: 'Costume grant' }), manager)
    expect((await req('GET', `/api/budgets/funding/${awardId}`, undefined, contact)).status).toBe(404)
    await step(awardId, 'offer')
    expect(await told(awardId)).toEqual([{ account_id: contact.accountId }])
    expect((await ok('GET', '/api/budgets/funding', undefined, contact)).awards.map((a: { id: string }) => a.id)).toContain(awardId)
    expect((await ok('GET', `/api/budgets/funding/${awardId}`, undefined, contact)).award).toMatchObject({ title: 'Costume grant', companyName: 'Lantern Theatre Company', state: 'offered', respondBy: '2026-12-13' })
    expect((await ok('GET', '/api/budgets/funding', undefined, stranger)).awards).toEqual([])
    expect((await req('GET', `/api/budgets/funding/${awardId}`, undefined, stranger)).status).toBe(404)
    expect((await req('POST', `/api/budgets/funding/${awardId}/answer`, { answer: 'accept', note: null }, stranger)).status).toBe(404)
  })

  it.skipIf(keptOff('companies'))('lets a contact accept, recording who answered, and refuses a second answer', async () => {
    const { budgetId, lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId), manager)
    await step(awardId, 'offer')
    expect((await req('POST', `/api/budgets/funding/${awardId}/answer`, { answer: 'accept', note: null }, contact)).status).toBe(200)
    expect(await rows('SELECT state, responded_by FROM budgets_awards WHERE id = ?', awardId)).toEqual([{ state: 'accepted', responded_by: contact.accountId }])
    expect(await committed(budgetId, lineId)).toBe(30_000)
    expect((await req('POST', `/api/budgets/funding/${awardId}/answer`, { answer: 'decline', note: null }, contact)).body.code).toBe('budgets.award.wrong-state')
  })

  it.skipIf(keptOff('companies'))('takes a decline with a note, and refuses an answer once the day to answer by has passed', async () => {
    const { lineId } = await approvedBudget()
    const declined = (await ok('POST', '/api/budgets/awards', fields(lineId), manager)).awardId
    await step(declined, 'offer')
    expect((await req('POST', `/api/budgets/funding/${declined}/answer`, { answer: 'decline', note: 'We have the money elsewhere' }, contact)).status).toBe(200)
    expect((await ok('GET', `/api/budgets/awards/${declined}`, undefined, manager)).award).toMatchObject({ state: 'declined', note: 'We have the money elsewhere' })
    const late = (await ok('POST', '/api/budgets/awards', fields(lineId), manager)).awardId
    await step(late, 'offer')
    setClock(Date.UTC(2026, 11, 14, 12))
    const refused = await req('POST', `/api/budgets/funding/${late}/answer`, { answer: 'accept', note: null }, contact)
    setClock(NOV_29)
    expect(refused.body.code).toBe('budgets.award.too-late')
  })

  it.skipIf(keptOff('companies'))('reminds the contacts once of an offer still unanswered as its day to answer by nears', async () => {
    const { lineId } = await approvedBudget()
    const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId, { title: 'Lighting grant' }), manager)
    await step(awardId, 'offer')
    const sweepOn = async (at: number) => {
      setClock(at)
      await inContext(async () => {
        const unit = createUnit()
        await sweep(unit.view())
        await unit.commit()
      })
      setClock(NOV_29)
    }
    await sweepOn(Date.UTC(2026, 11, 9, 12))
    expect(await told(awardId)).toHaveLength(1)
    await sweepOn(Date.UTC(2026, 11, 10, 12))
    await sweepOn(Date.UTC(2026, 11, 11, 12))
    expect(await told(awardId)).toEqual([{ account_id: contact.accountId }, { account_id: contact.accountId }])
  })

  describe('BC-39: claiming against an award with receipts', () => {
    const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF')
    const item = (amountMinor: number, lineId: string | null = null) => ({ spentOn: '2026-11-28', description: 'Timber', supplier: 'Wickes', amountMinor, lineId, noReceiptReason: null })
    async function acceptedAward(over: Record<string, unknown> = {}): Promise<{ budgetId: string, lineId: string, awardId: string }> {
      const { budgetId, lineId } = await approvedBudget()
      const { awardId } = await ok('POST', '/api/budgets/awards', fields(lineId, over), manager)
      await step(awardId, 'offer')
      await ok('POST', `/api/budgets/funding/${awardId}/answer`, { answer: 'accept', note: null }, contact)
      return { budgetId, lineId, awardId }
    }
    async function submitted(awardId: string, amountMinor: number): Promise<{ claimId: string, itemId: string }> {
      const { claimId } = await ok('POST', `/api/budgets/funding/${awardId}/claims`, { title: 'Set build' }, contact)
      const { itemId } = await ok('POST', `/api/budgets/claims/${claimId}/items`, { ...item(amountMinor), noReceiptReason: 'Lost in the get-in' }, contact)
      await ok('POST', `/api/budgets/claims/${claimId}/submit`, { declared: true }, contact)
      return { claimId, itemId }
    }
    const approve = async (claimId: string, itemId: string, lineId: string, approvedMinor: number) => {
      const { claim } = await ok('GET', `/api/budgets/claims/${claimId}`, undefined, manager)
      return req('POST', `/api/budgets/claims/${claimId}/approve`, { version: claim.version, items: [{ id: itemId, lineId, approvedMinor }] }, manager)
    }

    it.skipIf(keptOff('companies'))('lets a contact claim on the award\'s line with a receipt, decided by the award\'s manager and paid to the company', async () => {
      const { lineId, awardId } = await acceptedAward()
      expect((await req('POST', `/api/budgets/funding/${awardId}/claims`, { title: 'Set build' }, stranger)).status).toBe(404)
      const { claimId } = await ok('POST', `/api/budgets/funding/${awardId}/claims`, { title: 'Set build' }, contact)
      const other = (await approvedBudget()).lineId
      const { itemId } = await ok('POST', `/api/budgets/claims/${claimId}/items`, item(12_000, other), contact)
      const headers = { 'content-type': 'application/octet-stream', 'host': 'test', 'x-test-actor': JSON.stringify(contact) }
      const upload = await handle(new Request(`http://test/api/budgets/claims/${claimId}/items/${itemId}/receipts?name=receipt.pdf`, { method: 'POST', headers, body: PDF }))
      expect(upload.status).toBe(200)
      const view = await ok('GET', `/api/budgets/claims/${claimId}`, undefined, contact)
      expect(view.items[0]).toMatchObject({ lineId, receipts: [{ name: 'receipt.pdf' }] })
      expect(view.award).toMatchObject({ id: awardId, lineId, leftMinor: 30_000 })
      await ok('POST', `/api/budgets/claims/${claimId}/submit`, { declared: true }, contact)
      const asked = await rows<{ account_id: string }>("SELECT account_id FROM core_notifications WHERE type_key = 'budgets.claim-to-approve' AND subject_id = ?", claimId)
      expect(asked.map(r => r.account_id).sort()).toEqual([manager.accountId, treasurer.accountId].sort())
      expect((await approve(claimId, itemId, lineId, 12_000)).status).toBe(200)
      expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.claimedMinor).toBe(12_000)
      const owed = (await ok('GET', '/api/budgets/to-pay', undefined, payer)).claims.find((c: { id: string }) => c.id === claimId)
      expect(owed).toMatchObject({ claimant: 'Lantern Theatre Company', owedMinor: 12_000 })
      const shown = await ok('GET', `/api/budgets/funding/${awardId}`, undefined, contact)
      expect(shown.claims).toMatchObject([{ id: claimId, state: 'approved', approvedMinor: 12_000, mine: true }])
    })

    it.skipIf(keptOff('companies'))('never claims more than is left: refused at submission, and the second of two approvals that would overrun', async () => {
      const { lineId, awardId } = await acceptedAward()
      const { claimId: tooMuch } = await ok('POST', `/api/budgets/funding/${awardId}/claims`, { title: 'Everything' }, contact)
      await ok('POST', `/api/budgets/claims/${tooMuch}/items`, { ...item(31_000), noReceiptReason: 'Lost' }, contact)
      expect((await req('POST', `/api/budgets/claims/${tooMuch}/submit`, { declared: true }, contact)).body.code).toBe('budgets.award.over')
      const first = await submitted(awardId, 20_000)
      const second = await submitted(awardId, 20_000)
      expect((await approve(first.claimId, first.itemId, lineId, 20_000)).status).toBe(200)
      expect((await approve(second.claimId, second.itemId, lineId, 20_000)).body.code).toBe('budgets.award.over')
      expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.claimedMinor).toBe(20_000)
    })

    it.skipIf(keptOff('companies'))('keeps an award past its last day to claim open while a claim made in time is undecided, then closes it', async () => {
      const { lineId, awardId } = await acceptedAward()
      const { claimId, itemId } = await submitted(awardId, 12_000)
      const sweptOn = async (ms: number) => {
        setClock(ms)
        await inContext(async () => {
          const unit = createUnit()
          await sweep(unit.view())
          await unit.commit()
        })
        setClock(NOV_29)
      }
      await sweptOn(Date.UTC(2027, 3, 1, 12))
      expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.state).toBe('accepted')
      expect((await approve(claimId, itemId, lineId, 12_000)).status).toBe(200)
      await sweptOn(Date.UTC(2027, 3, 2, 12))
      expect((await ok('GET', `/api/budgets/awards/${awardId}`, undefined, manager)).award.state).toBe('closed')
    })

    it.skipIf(keptOff('companies'))('never marks a claim against an award "not asked first": the award is its permission (BC-28)', async () => {
      await inContext(async () => {
        const unit = createUnit()
        await changeSetting(unit.view(), 'budgets.requests.expected-above', 500, { reason: 'test', confirm: true })
        await unit.commit()
      })
      const { awardId } = await acceptedAward()
      const { claimId } = await submitted(awardId, 12_000)
      const { review } = await ok('GET', `/api/budgets/claims/${claimId}`, undefined, manager)
      expect(review.marks.notAskedFirst).toBe(false)
      await inContext(async () => {
        const unit = createUnit()
        await changeSetting(unit.view(), 'budgets.requests.expected-above', null, { reason: 'test', reset: true, confirm: true })
        await unit.commit()
      })
    })

    it.skipIf(keptOff('companies'))('takes claims only against an accepted award paid against receipts', async () => {
      const { lineId } = await approvedBudget()
      const offered = (await ok('POST', '/api/budgets/awards', fields(lineId), manager)).awardId
      await step(offered, 'offer')
      expect((await req('POST', `/api/budgets/funding/${offered}/claims`, { title: 'Early' }, contact)).body.code).toBe('budgets.award.wrong-state')
      const { awardId: lump } = await acceptedAward({ paidAs: 'lump-sum' })
      expect((await req('POST', `/api/budgets/funding/${lump}/claims`, { title: 'Twice' }, contact)).body.code).toBe('budgets.award.wrong-state')
    })
  })
})

describe('a company merge (Companies G5)', () => {
  const merged = (mergeId: string, from: string, to: string, undone: boolean) => inContext(async () => {
    const unit = createUnit()
    await companyMerged({ name: 'companies.company.merged', payload: { mergeId, survivorId: to, mergedId: from, undone } } as never, unit.view())
    await unit.commit()
  })
  const companyOf = async (id: string) => (await rows<{ company_id: string }>('SELECT company_id FROM budgets_awards WHERE id = ?', id))[0]!.company_id

  it.skipIf(keptOff('companies'))('moves the merged company\'s awards to the company kept, and its undo moves back exactly those', async () => {
    const duplicate = newId('com')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', duplicate, 'Lantern Theatre Co')
    const { lineId } = await approvedBudget()
    const { awardId: moved } = await ok('POST', '/api/budgets/awards', fields(lineId, { companyId: duplicate }), manager)
    const { awardId: stays } = await ok('POST', '/api/budgets/awards', fields(lineId), manager)
    await merged('cpm_awards', duplicate, company, false)
    expect(await rows("SELECT 1 FROM core_audit WHERE record_id = ? AND detail LIKE '%cpm_awards%'", company)).toHaveLength(1)
    // Delivered twice, it moves nothing more.
    await merged('cpm_awards', duplicate, company, false)
    expect(await companyOf(moved)).toBe(company)
    expect(await companyOf(stays)).toBe(company)
    expect((await ok('GET', `/api/budgets/awards/${moved}`, undefined, manager)).award.companyName).toBe('Lantern Theatre Company')

    await merged('cpm_awards', duplicate, company, true)
    expect(await companyOf(moved)).toBe(duplicate)
    expect(await companyOf(stays)).toBe(company)
  })
})

describe('offering within budget (ruling 10, C3)', () => {
  it.skipIf(keptOff('companies'))('refuses whoever looks after awards an offer that takes the line over, counting other offers, and lets the treasurer make it', async () => {
    // Its own manager, made last so earlier tests never ask it to decide a claim, with its own rate limit.
    setClock(NOV_29 + 5 * 60_000) // not-policy: past the earlier tests' rate-limit window
    const own = await account('Oli Offers', MANAGE)
    const offer = (id: string) => req('POST', `/api/budgets/awards/${id}/step`, { step: 'offer', note: null }, own)
    const { lineId } = await approvedBudget()
    const first = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 70_000 }), own)).awardId
    expect((await offer(first)).status).toBe(200)
    const second = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 40_000 }), own)).awardId
    const refused = await offer(second)
    expect(refused.body).toMatchObject({ code: 'budgets.award.over-budget', detail: { overMinor: '10000' } })
    const byTreasurer = await req('POST', `/api/budgets/awards/${second}/step`, { step: 'offer', note: null }, treasurer)
    expect(byTreasurer.status, JSON.stringify(byTreasurer.body)).toBe(200)
    setClock(NOV_29)
  })
})

describe('offering above the second-approval threshold (ruling 10, C4)', () => {
  it.skipIf(keptOff('companies'))('needs a treasurer other than whoever drafted the terms, and leaves offers within it alone', async () => {
    setClock(NOV_29 + 10 * 60_000) // not-policy: past the earlier tests' rate-limit window
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'budgets.claims.second-approval-above', 20_000, { reason: 'test' })
      await unit.commit()
    })
    const own = await account('Sam Second', MANAGE)
    const offer = (id: string, by: Actor) => req('POST', `/api/budgets/awards/${id}/step`, { step: 'offer', note: null }, by)
    const { lineId } = await approvedBudget()
    const small = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 20_000 }), own)).awardId
    expect((await offer(small, own)).status).toBe(200)

    const drafted = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 25_000 }), own)).awardId
    expect((await offer(drafted, own)).body).toMatchObject({ code: 'budgets.award.second' })
    const alone = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 25_000 }), treasurer)).awardId
    expect((await offer(alone, treasurer)).body).toMatchObject({ code: 'budgets.award.second' })
    // Whoever last set the terms drafted them: the treasurer's change leaves the treasurer alone.
    await ok('PUT', `/api/budgets/awards/${drafted}`, fields(lineId, { amountMinor: 26_000 }), treasurer)
    expect((await offer(drafted, treasurer)).body).toMatchObject({ code: 'budgets.award.second' })
    expect((await offer(alone, own)).body).toMatchObject({ code: 'budgets.award.second' })
    const byTreasurer = (await ok('POST', '/api/budgets/awards', fields(lineId, { amountMinor: 25_000 }), own)).awardId
    expect((await offer(byTreasurer, treasurer)).status).toBe(200)
    expect(await rows('SELECT created_by, offered_by FROM budgets_awards WHERE id = ?', byTreasurer)).toEqual([{ created_by: own.accountId, offered_by: treasurer.accountId }])

    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'budgets.claims.second-approval-above', null, { reason: 'test' })
      await unit.commit()
    })
    setClock(NOV_29)
  })
})
