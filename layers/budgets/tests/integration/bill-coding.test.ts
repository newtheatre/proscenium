// Budget lines on bill lines (IE-24) through invoicing.cost-coding: offered on the bill editor, an
// unknown line refused, going over only warned of, and on approval the entry carries the budget line
// and a spending request the line names is fulfilled in the same unit.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { setAccessProvider } from '#kit/access'
import { call, deliver, env, inContext, keptOff, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { identityAccess } from '../../../core/server/identity/access'
import { ensureSystemAccounts } from '../../../finance/server/services'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { ensureModuleDefaults } from '../../../core/server/identity/defaults'
import upload from '../../../core/server/api/core/files/index.post'
import billsPost from '../../../invoicing/server/api/invoicing/bills/index.post'
import billNew from '../../../invoicing/server/api/invoicing/bills/new.get'
import billGet from '../../../invoicing/server/api/invoicing/bills/[id].get'
import billFile from '../../../invoicing/server/api/invoicing/bills/[id]/file.post'
import billSubmit from '../../../invoicing/server/api/invoicing/bills/[id]/submit.post'
import billApprove from '../../../invoicing/server/api/invoicing/bills/[id]/approve.post'
import billCredit from '../../../invoicing/server/api/invoicing/bills/[id]/credit.post'
import seed from '../../server/listeners/categories'
import budgetsPost from '../../server/api/budgets/budgets/index.post'
import budgetGet from '../../server/api/budgets/budgets/[id].get'
import proposePost from '../../server/api/budgets/budgets/[id]/propose.post'
import approvePost from '../../server/api/budgets/budgets/[id]/approve.post'
import linesPost from '../../server/api/budgets/budgets/[id]/lines.post'
import holdersPost from '../../server/api/budgets/budgets/[id]/holders.post'
import requestsPost from '../../server/api/budgets/requests/index.post'
import requestApprove from '../../server/api/budgets/requests/[id]/approve.post'

const handle = server({
  'POST /api/core/files': upload,
  'POST /api/invoicing/bills': billsPost,
  'GET /api/invoicing/bills/new': billNew,
  'GET /api/invoicing/bills/:id': billGet,
  'POST /api/invoicing/bills/:id/file': billFile,
  'POST /api/invoicing/bills/:id/submit': billSubmit,
  'POST /api/invoicing/bills/:id/approve': billApprove,
  'POST /api/invoicing/bills/:id/credit': billCredit,
  'POST /api/budgets/budgets': budgetsPost,
  'GET /api/budgets/budgets/:id': budgetGet,
  'POST /api/budgets/budgets/:id/propose': proposePost,
  'POST /api/budgets/budgets/:id/approve': approvePost,
  'POST /api/budgets/budgets/:id/lines': linesPost,
  'POST /api/budgets/budgets/:id/holders': holdersPost,
  'POST /api/budgets/requests': requestsPost,
  'POST /api/budgets/requests/:id/approve': requestApprove,
})

const NOV_24 = Date.UTC(2026, 10, 24, 12)
const MANAGE = ['budgets.budget.view', 'budgets.budget.manage', 'budgets.budget.approve', 'budgets.budget.hold', 'budgets.category.manage']
type Actor = ReturnType<typeof person>

async function req<T = any>(method: string, path: string, body: unknown, actor: Actor): Promise<{ status: number, body: T }> {
  const headers = method === 'GET' ? {} : { 'idempotency-key': newId('req') }
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body, headers })
  return { status: response.status, body: await response.json() as T }
}
async function ok<T = any>(method: string, path: string, body: unknown, actor: Actor): Promise<T> {
  const r = await req<T>(method, path, body, actor)
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
async function account(name: string, abilities: string[] = []): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(id, name, NOV_24, NOV_24).run()
  if (abilities.length) {
    const roleId = newId('rol')
    await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Test role', 0, 1, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOV_24).run()
    for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
    await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOV_24 - 1000, NOV_24 - 1000).run()
  }
  return person([], { accountId: id, reassertedAt: NOV_24 })
}
async function attachPdf(billId: string, actor: Actor): Promise<void> {
  const response = await handle(new Request(`http://test/api/core/files?slot=invoicing.bill-file&owner=${billId}&name=invoice.pdf`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', 'x-test-actor': JSON.stringify({ ...actor, reassertedAt: nowMs() }) },
    body: new TextEncoder().encode('%PDF-1.4\n% a supplier\'s invoice\n%%EOF\n') as BodyInit,
  }))
  const { id } = await response.json() as { id: string }
  await deliver()
  await ok('POST', `/api/invoicing/bills/${billId}/file`, { fileId: id }, actor)
}

let manager: Actor
let logger: Actor
let approver: Actor
let expense = ''
let budgetId = ''
let lineId = ''
let requestId = ''
let n = 0
let billOf = ''
const billLine = (extra: Record<string, unknown> = {}) => ({ description: 'Timber for the set', quantityMilli: 1000, unitMinor: 12_000, accountId: expense, ...extra })
const logBill = (lines: unknown[]) => req('POST', '/api/invoicing/bills', { party: { kind: 'one-off' }, billToName: 'Trent Timber Ltd', supplierNumber: `TT-${++n}`, issueOn: '2026-11-20', lines }, logger)

beforeAll(async () => {
  // The whole file is about Invoicing's bills, so the soft-dependency run with it off skips it.
  if (keptOff('invoicing')) return
  setAccessProvider({ ...identityAccess, actor: testAccess.actor })
  setClock(NOV_24)
  for (const id of ['finance', 'payments', 'invoicing', 'budgets']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    for (const id of ['finance', 'payments', 'invoicing', 'budgets']) await ensureSystemAccounts(unit.view(), id)
    await seed({ payload: { moduleId: 'budgets' } } as any, unit.view())
    await unit.commit()
    await ensureVocabularies('core')
    await ensureModuleDefaults('budgets', 'acc_testenabler')
  })
  expense = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.general-expenses'"))[0]!.id
  manager = await account('Mo Manager', MANAGE)
  const treasurer = await account('Tara Treasurer', [...MANAGE, 'budgets.claim.approve-any'])
  logger = await account('Lee Logger', ['invoicing.bill.log', 'invoicing.bill.view'])
  approver = await account('Ada Approver', ['invoicing.bill.approve', 'invoicing.bill.view'])
  ;({ budgetId } = await ok('POST', '/api/budgets/budgets', { scope: 'general', name: 'Medea' }, manager))
  const categoryId = (await rows<{ id: string }>("SELECT id FROM budgets_categories WHERE slug = 'set'"))[0]!.id
  ;({ lineId } = await ok('POST', `/api/budgets/budgets/${budgetId}/lines`, { name: 'Set', kind: 'expense', categoryId, amountMinor: 10_000 }, manager))
  await ok('POST', `/api/budgets/budgets/${budgetId}/propose`, {}, manager)
  await ok('POST', `/api/budgets/budgets/${budgetId}/approve`, {}, treasurer)
  const holder = await account('Hal Holder')
  await ok('POST', `/api/budgets/budgets/${budgetId}/holders`, { accountId: holder.accountId }, manager)
  const asker = await account('Ash Asker', ['budgets.request.make'])
  ;({ requestId } = await ok('POST', '/api/budgets/requests', { lineId, amountMinor: 6_000, description: 'Timber for the flats' }, asker))
  await ok('POST', `/api/budgets/requests/${requestId}/approve`, {}, holder)
})
afterAll(() => setAccessProvider(testAccess))

describe.skipIf(keptOff('invoicing'))('IE-24: charging a bill line to a budget line', () => {
  it('offers the approved budget\'s spending lines with their open requests', async () => {
    const { choices } = await ok('GET', '/api/invoicing/bills/new', undefined, logger)
    expect(choices.budgetLines).toEqual([{ id: lineId, name: 'Set', budgetName: 'Medea', remainingMinor: 4_000, requests: [{ id: requestId, description: 'Timber for the flats', remainingMinor: 6_000 }] }])
  })

  it('refuses a line not offered, and a request not open on the line', async () => {
    expect((await logBill([billLine({ budgetLineId: 'bgl_nosuchline' })])).body).toMatchObject({ code: 'invoicing.bill.budget-line', fields: { 'lines.0.budgetLineId': 'invoicing.bill.budget-line' } })
    expect((await logBill([billLine({ budgetLineId: lineId, budgetRequestId: 'bgr_nosuchrequest' })])).body.code).toBe('invoicing.bill.budget-request')
    expect((await logBill([billLine({ budgetRequestId: requestId })])).status).toBe(422)
  })

  it('warns when the bill takes the line over, approves it, posts against the line and fulfils the request', async () => {
    const made = await logBill([billLine({ budgetLineId: lineId, budgetRequestId: requestId })])
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const billId = made.body.billId
    // £120 less the £60 the request already holds, against £40 left: £20 over, a warning only.
    expect((await ok('GET', `/api/invoicing/bills/${billId}`, undefined, logger)).overBudget).toEqual([{ position: 0, lineName: 'Set', budgetName: 'Medea', overByMinor: 2_000 }])
    await attachPdf(billId, logger)
    await ok('POST', `/api/invoicing/bills/${billId}/submit`, { version: (await ok('GET', `/api/invoicing/bills/${billId}`, undefined, logger)).bill.version }, logger)
    const shown = (await ok('GET', `/api/invoicing/bills/${billId}`, undefined, approver)).bill
    await ok('POST', `/api/invoicing/bills/${billId}/approve`, { version: shown.version, expectedTotalMinor: shown.totalMinor }, approver)
    expect(await rows('SELECT amount_minor FROM finance_entries WHERE budget_line_id = ?', lineId)).toEqual([{ amount_minor: 12_000 }])
    expect(await rows('SELECT state, fulfilled_minor FROM budgets_spending_requests WHERE id = ?', requestId)).toEqual([{ state: 'fulfilled', fulfilled_minor: 6_000 }])
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'budgets.request' AND record_id = ? AND action = 'state' AND detail LIKE ?", requestId, `%${billId}%`)).toHaveLength(1)
    const line = (await ok('GET', `/api/budgets/budgets/${budgetId}`, undefined, manager)).lines.find((l: { id: string }) => l.id === lineId)
    expect(line.figures).toMatchObject({ actualMinor: 12_000, committedMinor: 0, remainingMinor: -2_000 })
    expect((await ok('GET', `/api/invoicing/bills/${billId}`, undefined, approver)).overBudget).toEqual([])
    billOf = billId
  })

  it('takes a supplier\'s credit note off the budget line', async () => {
    const [billed] = (await ok('GET', `/api/invoicing/bills/${billOf}`, undefined, logger)).lines
    const { creditNoteId } = await ok('POST', `/api/invoicing/bills/${billOf}/credit`, { lines: [{ lineId: billed.id, netMinor: 2_000 }], number: 'TT-CN-1', issueOn: '2026-11-23', expectedTotalMinor: 2_000 }, logger)
    const note = (await ok('GET', `/api/invoicing/bills/${creditNoteId}`, undefined, approver)).bill
    await ok('POST', `/api/invoicing/bills/${creditNoteId}/approve`, { version: note.version, expectedTotalMinor: note.totalMinor }, approver)
    const line = (await ok('GET', `/api/budgets/budgets/${budgetId}`, undefined, manager)).lines.find((l: { id: string }) => l.id === lineId)
    expect(line.figures).toMatchObject({ actualMinor: 10_000, remainingMinor: 0 })
  })
})
