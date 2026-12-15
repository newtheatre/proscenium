// Floating tab receipts (BAR-28; T-I35): the receipt goes once to the address given, with items and
// total; the address is then cleared and its digest kept; the address may be given when opening or when
// settling, never for a staff tab; the tab shows in the history of the account whose verified address
// it was, and in its download, and erasure clears the name and digest while the money stays.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock, type Actor, type UnitView } from '#kit'
import { attest, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import tabsPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import myTabGet from '../../server/api/bar/my-tab/index.get'
import standardListener from '../../server/listeners/standard-price-list'
import exporter from '../../server/contributions/core.export-contributor/tabs'
import eraser from '../../server/contributions/core.erasure-handler/tabs'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 21) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'GET /api/bar/my-tab': myTabGet,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.tab.open'], { reassertedAt: NOW })

async function run<T>(fn: (unit: UnitView) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit.view())
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST', path: string, body?: unknown, actor: Actor = seller) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'POST' ? { 'idempotency-key': newId('req') } : {} })
  return { status: response.status, body: await response.json() as any }
}

const cash = newId('ppa')
const s = { outlet: '', crisps: '', cider: '' }
const tab = async (id: string) => (await rows<{ holder_name: string | null, holder_email: string | null, holder_email_digest: string | null, receipt_sent_at: number | null, state: string, total_minor: number }>(
  'SELECT holder_name, holder_email, holder_email_digest, receipt_sent_at, state, total_minor FROM bar_tabs WHERE id = ?', id))[0]!
const receipts = (address: string) => rows<{ payload: string }>("SELECT payload FROM core_notifications WHERE type_key = 'bar.tab-receipt' AND address = ?", address)
const openTab = async (name: string, email?: string) => {
  const made = await send('POST', '/api/bar/tabs', { outletId: s.outlet, name, email })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body.id as string
}
const charge = (tabId: string, lines: [string, number][], total: number) =>
  send('POST', `/api/bar/tabs/${tabId}/charge`, { outletId: s.outlet, clientKey: newId('key'), lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor: total })
const settle = (tabId: string, total: number, email?: string) =>
  send('POST', '/api/payments/till/sale', { panels: [{ basket: 'bar', input: { outletId: s.outlet, tabId, expectedTotalMinor: total, email } }] })
const pay = (intentId: string) => inContext(() => attest({ intentId, providerAccountId: cash, method: 'cash' }), seller)

afterAll(() => setAccessProvider(testAccess))
beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await run(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit)
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit)
  })
  await run(async (unit) => {
    const categoryId = addCategory(unit, { name: 'Receipt snacks' })
    s.crisps = (await addProduct(unit, { categoryId, name: 'Receipt crisps' }, { amountMinor: 150 }, seller.accountId!)).variantId
    s.cider = (await addProduct(unit, { categoryId, name: 'Receipt juice' }, { name: 'Bottle', amountMinor: 300 }, seller.accountId!)).variantId
    s.outlet = addOutlet(unit, { name: 'Receipt bar', kind: 'bar' })
  })
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await run(unit => changeSetting(unit, 'bar.tabs.enabled', true, { reason: 'test' }))
  await run(unit => openSession(unit, { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await run(unit => ensureSystemAccounts(unit, 'bar'))
})

describe('receipts for floating tabs (T-I35)', () => {
  let priya = ''

  it('keep the address given when the tab opens, with its digest', async () => {
    priya = await openTab('Priya', ' Priya@Example.org ')
    expect(await tab(priya)).toMatchObject({ holder_email: 'priya@example.org', receipt_sent_at: null })
    expect((await tab(priya)).holder_email_digest).toBeTruthy()
    expect((await send('POST', '/api/bar/tabs', { outletId: s.outlet, name: 'Wrong', email: 'not an address' })).status).toBe(422)
  })

  it('send the receipt once, item by item with the total, then clear the address and keep the digest', async () => {
    expect((await charge(priya, [[s.crisps, 2]], 300)).status).toBe(200)
    expect((await charge(priya, [[s.cider, 1]], 300)).status).toBe(200)
    const digest = (await tab(priya)).holder_email_digest
    const made = await settle(priya, 600)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    await pay(made.body.intentId)
    // The payment's answer again: Payments refuses it, and nothing more is sent.
    await expect(pay(made.body.intentId)).rejects.toThrow()
    const sent = await receipts('priya@example.org')
    expect(sent).toHaveLength(1)
    expect(JSON.parse(sent[0]!.payload)).toMatchObject({ outlet: 'Receipt bar', items: '2 × Receipt crisps: £3.00\nReceipt juice, Bottle: £3.00', total: '£6.00' })
    expect(await tab(priya)).toMatchObject({ state: 'settled', holder_email: null, holder_email_digest: digest, receipt_sent_at: NOW, holder_name: 'Priya' })
  })

  it('take the address when the tab is settled instead, and send nothing without one', async () => {
    const sam = await openTab('Sam')
    expect((await charge(sam, [[s.crisps, 1]], 150)).status).toBe(200)
    const made = await settle(sam, 150, 'sam@example.org')
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    await pay(made.body.intentId)
    expect(await receipts('sam@example.org')).toHaveLength(1)

    const quiet = await openTab('Quiet')
    expect((await charge(quiet, [[s.crisps, 1]], 150)).status).toBe(200)
    const paid = await settle(quiet, 150)
    await pay(paid.body.intentId)
    expect(await tab(quiet)).toMatchObject({ state: 'settled', holder_email_digest: null, receipt_sent_at: null })
  })

  it('refuse an address for a staff tab, whose holder sees it on My bar tab', async () => {
    const holder = newId('acc')
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Staff holder', 'staff', ?)").bind(holder, NOW).run()
    setAccessProvider({ ...testAccess, grants: async actor => actor.grants ?? (actor.accountId === holder ? [{ ability: 'bar.tab.hold', via: 'role' }] : []) as never })
    const staff = newId('btab')
    await env.DB.prepare(`INSERT INTO bar_tabs (id, kind, realm, holder_name, holder_account, state, total_minor, currency, opened_by, opened_at, created_at, updated_at)
      VALUES (?, 'staff', 'members', 'Staff holder', ?, 'open', 0, 'GBP', ?, ?, ?, ?)`).bind(staff, holder, holder, NOW, NOW, NOW).run()
    expect((await charge(staff, [[s.crisps, 1]], 150)).status).toBe(200)
    expect((await settle(staff, 150, 'staff@example.org')).body.code).toBe('bar.tab.staff-receipt')
  })
})

describe('a receipt address that is someone\'s verified address', () => {
  const account = newId('acc')

  beforeAll(async () => {
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Priya', 'self', ?, ?)").bind(account, NOW, NOW).run()
    await env.DB.prepare("INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, 'priya@example.org', ?, 'self', ?)").bind(newId('aem'), account, NOW, NOW).run()
  })

  it('shows the tab in that account\'s history, and in its download with what was on it', async () => {
    const mine = await send('GET', '/api/bar/my-tab', undefined, person(['bar.tab.hold'], { accountId: account }))
    expect(mine.status, JSON.stringify(mine.body)).toBe(200)
    expect(mine.body.history).toMatchObject([{ kind: 'floating', outlet: 'Receipt bar', state: 'settled', totalMinor: 600 }])
    const parts = await inContext(() => exporter.export({ accountId: account, emails: ['priya@example.org'] }))
    const tabs = JSON.parse(parts[0]!.bytes as string)
    expect(tabs).toMatchObject([{ outlet: 'Receipt bar', totalMinor: 600, lines: [{ item: 'Receipt crisps', quantity: 2 }, { item: 'Receipt juice, Bottle', quantity: 1 }] }])
  })

  it('clears the name and the digest on erasure, and keeps the money', async () => {
    const id = (await rows<{ id: string }>("SELECT id FROM bar_tabs WHERE holder_name = 'Priya'"))[0]!.id
    await run(unit => eraser.erase(unit, { accountId: account, emails: ['priya@example.org'] }))
    expect(await tab(id)).toMatchObject({ holder_name: null, holder_email_digest: null, total_minor: 600, state: 'settled' })
    expect(await inContext(() => exporter.export({ accountId: account, emails: ['priya@example.org'] }))).toEqual([])
  })
})
