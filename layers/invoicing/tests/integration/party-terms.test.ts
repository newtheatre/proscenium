// A party's standing terms on its own page (IE-29; I-06, I-08): days to pay, a reference, reminders and,
// for a person, the address; set once and read when an invoice to them is drafted and falls due.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock, type Actor } from '#kit'
import { ensureSystemAccounts } from '#modules/finance'
import starterListener from '../../server/listeners/starter-profile'
import partyGet from '../../server/api/invoicing/parties/[module]/[id].get'
import partyPut from '../../server/api/invoicing/parties/[module]/[id].put'
import listPost from '../../server/api/invoicing/invoices/index.post'
import oneGet from '../../server/api/invoicing/invoices/[id].get'
import issuePost from '../../server/api/invoicing/invoices/[id]/issue.post'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const handle = server({
  'GET /api/invoicing/parties/:module/:id': partyGet,
  'PUT /api/invoicing/parties/:module/:id': partyPut,
  'POST /api/invoicing/invoices': listPost,
  'GET /api/invoicing/invoices/:id': oneGet,
  'POST /api/invoicing/invoices/:id/issue': issuePost,
})
const treasurer = person(['invoicing.invoice.view', 'invoicing.invoice.draft', 'invoicing.invoice.issue'])
const viewer = person(['invoicing.invoice.view'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const send = async (method: string, path: string, body?: unknown, actor: Actor = treasurer) => {
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body, headers: { 'idempotency-key': crypto.randomUUID() } })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const terms = { termsDays: 14, standingReference: 'PO 7781', defaultTaxCode: null, sendReminders: false, address: '2 Mill Lane\nNG7 2RD', note: 'Pays by BACS on Fridays' }
let income = ''
const ada = newId('acc')

beforeAll(async () => {
  setClock(NOV_30)
  for (const id of ['finance', 'payments', 'companies', 'invoicing']) await setModule(id, true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'invoicing']) await ensureSystemAccounts(unit.view(), id)
  })
  await commit(unit => starterListener({ payload: { moduleId: 'invoicing' } } as never, unit.view()))
  income = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'invoicing.other-income'"))[0]!.id
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ada Hirer', 'invite', ?, ?)").bind(ada, NOV_30, NOV_30).run()
})

describe('a person\'s standing terms (IE-29)', () => {
  it('shows the theatre\'s terms until the party has its own, and only someone who drafts invoices may set them', async () => {
    const shown = await send('GET', `/api/invoicing/parties/core/${ada}`, undefined, viewer)
    expect(shown.body).toMatchObject({ terms: { termsDays: null, standingReference: '', sendReminders: true }, person: true, theatreTermsDays: 30, taxCodes: [], canChange: false })
    expect((await send('PUT', `/api/invoicing/parties/core/${ada}`, terms, viewer)).status).toBe(403)
    expect((await send('PUT', `/api/invoicing/parties/core/${newId('acc')}`, terms)).status).toBe(404)
    expect((await send('PUT', `/api/invoicing/parties/elsewhere/${ada}`, terms)).status).toBe(404)
    expect((await send('PUT', `/api/invoicing/parties/core/${ada}`, { ...terms, defaultTaxCode: 'standard' })).body.code).toBe('invoicing.party.tax-code')
    expect((await send('PUT', `/api/invoicing/parties/core/${ada}`, { ...terms, termsDays: 121 })).status).toBe(422)
    expect((await send('PUT', `/api/invoicing/parties/core/${ada}`, terms)).status).toBe(200)
    expect((await send('PUT', `/api/invoicing/parties/core/${ada}`, terms)).status).toBe(200)
    expect((await send('GET', `/api/invoicing/parties/core/${ada}`)).body).toMatchObject({ terms, canChange: true })
    expect(await rows("SELECT account_id FROM invoicing_parties WHERE party_module = 'core' AND party_id = ?", ada)).toEqual([{ account_id: ada }])
    expect(await rows("SELECT action FROM core_audit WHERE record_type = 'invoicing.party' ORDER BY at, rowid")).toEqual([{ action: 'create' }, { action: 'update' }])
  })

  it('starts an invoice to them on their reference, address and reminders, and dates it due on their terms', async () => {
    const made = await send('POST', '/api/invoicing/invoices', { party: { kind: 'account', accountId: ada }, lines: [{ description: 'Studio hire', quantityMilli: 1000, unitMinor: 6000, accountId: income }] })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const { invoice } = (await send('GET', `/api/invoicing/invoices/${made.body.invoiceId}`)).body
    expect(invoice).toMatchObject({ reference: 'PO 7781', billToAddress: '2 Mill Lane\nNG7 2RD' })
    expect(await rows('SELECT reminders_on FROM invoicing_invoices WHERE id = ?', invoice.id)).toEqual([{ reminders_on: 0 }])
    const issued = await send('POST', `/api/invoicing/invoices/${invoice.id}/issue`, { version: invoice.version, expectedTotalMinor: 6000, send: false })
    expect(issued.status, JSON.stringify(issued.body)).toBe(200)
    expect(await rows('SELECT issue_on, due_on FROM invoicing_invoices WHERE id = ?', invoice.id)).toEqual([{ issue_on: '2026-11-30', due_on: '2026-12-14' }])
  })

  it('keeps the reference typed on the invoice over the standing one', async () => {
    const made = await send('POST', '/api/invoicing/invoices', { party: { kind: 'account', accountId: ada }, reference: 'Panto hire', lines: [{ description: 'Studio hire', quantityMilli: 1000, unitMinor: 6000, accountId: income }] })
    expect((await rows('SELECT reference FROM invoicing_invoices WHERE id = ?', made.body.invoiceId))[0]).toEqual({ reference: 'Panto hire' })
  })
})

describe('a company\'s standing terms (IE-29)', () => {
  it('sets them for a company Companies keeps, with no address of its own', async () => {
    const id = newId('cpy')
    await rows('INSERT INTO companies_companies (id, name, address, created_at, updated_at) VALUES (?, \'Lamps Ltd\', \'4 Wharf Road\', 0, 0)', id)
    expect((await send('PUT', `/api/invoicing/parties/companies/${newId('cpy')}`, terms)).status).toBe(404)
    expect((await send('PUT', `/api/invoicing/parties/companies/${id}`, terms)).status).toBe(200)
    expect((await send('GET', `/api/invoicing/parties/companies/${id}`)).body).toMatchObject({ person: false, terms: { termsDays: 14, standingReference: 'PO 7781', address: '' } })
    expect(await rows("SELECT account_id FROM invoicing_parties WHERE party_module = 'companies' AND party_id = ?", id)).toEqual([{ account_id: null }])
  })
})
