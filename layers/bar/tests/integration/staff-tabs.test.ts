// Staff tabs (BAR-27; T-I34, T-N13): a holder adds to their own tab from "My bar tab" at a
// self-service outlet, opening it on the first charge, with drinks that need an age check left out
// unless the bar allows them; a seller finds a staff tab by name and charges it at any bar till, or
// starts it for a holder and never for anyone else; the fact gives the holder a standing; and the
// holder of an old unpaid tab is reminded once, then weekly.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, fact, newId, setAccessProvider, setClock, type Actor } from '#kit'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { kitGrantsOf } from '../../../core/server/identity/grants'
import myTabGet from '../../server/api/bar/my-tab/index.get'
import menuGet from '../../server/api/bar/my-tab/menu.get'
import selfPost from '../../server/api/bar/my-tab/charge.post'
import staffGet from '../../server/api/bar/tabs/staff/index.get'
import staffPost from '../../server/api/bar/tabs/staff/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import tabsPost from '../../server/api/bar/tabs/index.post'
import remind from '../../server/tasks/remind-staff-tabs'
import owedCount from '../../server/contributions/core.count/my-tab-owed'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const DAY = 86_400_000 // not-policy: a test's day
const NOW = Date.UTC(2026, 10, 30, 18) // not-policy: a test's moment
const handle = server({
  'GET /api/bar/my-tab': myTabGet,
  'GET /api/bar/my-tab/menu': menuGet,
  'POST /api/bar/my-tab/charge': selfPost,
  'GET /api/bar/tabs/staff': staffGet,
  'POST /api/bar/tabs/staff': staffPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'POST /api/bar/tabs': tabsPost,
})
const seller = person(['bar.sale.sell', 'bar.tab.open'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST', path: string, body: unknown, actor: Actor) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'POST' ? { 'idempotency-key': newId('req') } : {} })
  return { status: response.status, body: await response.json() as any }
}
/** An account that holds the given abilities through a role, as holdersOf reads them. */
async function account(name: string, abilities: string[]): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(id, name, NOW, NOW).run()
  const roleId = newId('rol')
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Test role', 0, 0, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOW).run()
  for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
  await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOW - 1000, NOW - 1000).run()
  return person(abilities, { accountId: id, reassertedAt: NOW })
}

const s = { bar: '', kiosk: '', pint: '', crisps: '' }
let holder: Actor
let other: Actor
const basket = (outletId: string, lines: [string, number][], expectedTotalMinor: number) =>
  ({ outletId, clientKey: newId('key'), lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor })
const self = (outletId: string, lines: [string, number][], total: number, attested?: boolean) => send('POST', '/api/bar/my-tab/charge', { basket: basket(outletId, lines, total), attested }, holder)
const staffTab = async () => (await rows<{ id: string, state: string, total_minor: number, holder_name: string, outlet_id: string | null }>("SELECT id, state, total_minor, holder_name, outlet_id FROM bar_tabs WHERE kind = 'staff' AND holder_account = ?", holder.accountId))[0]

beforeAll(async () => {
  setClock(NOW)
  // Whether someone still holds bar.tab.hold is read from their roles, as in the running site.
  setAccessProvider({ ...testAccess, grants: async actor => actor.grants?.length ? actor.grants : actor.accountId ? await kitGrantsOf(actor.accountId) : [] })
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Staff drinks' })
    s.pint = (await addProduct(v, { categoryId, name: 'Staff lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    s.crisps = (await addProduct(v, { categoryId, name: 'Staff crisps' }, { amountMinor: 150 }, seller.accountId!)).variantId
    s.bar = addOutlet(v, { name: 'Staff bar', kind: 'bar', selfService: true })
    s.kiosk = addOutlet(v, { name: 'Staff kiosk', kind: 'kiosk' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  holder = await account('Sam Holder', ['bar.tab.hold'])
  other = await account('Ola Other', ['bar.sale.view'])
})

afterAll(() => setAccessProvider(testAccess))

describe('my bar tab (T-I34)', () => {
  it('offers the self-service outlets and leaves out drinks that need an age check', async () => {
    const mine = await send('GET', '/api/bar/my-tab', undefined, holder)
    expect(mine.body).toMatchObject({ enabled: true, tab: null, sales: [], outlets: [{ id: s.bar, name: 'Staff bar' }] })
    const menu = await send('GET', `/api/bar/my-tab/menu?outlet=${s.bar}`, undefined, holder)
    expect(menu.body.categories.flatMap((c: { items: { variantId: string }[] }) => c.items.map(i => i.variantId))).toEqual([s.crisps])
    expect((await send('GET', `/api/bar/my-tab/menu?outlet=${s.kiosk}`, undefined, holder)).body.code).toBe('bar.tab.not-self-service')
    expect((await send('GET', '/api/bar/my-tab', undefined, other)).status).toBe(403)
  })

  it('opens the tab on the first charge, self-served by the holder, with stock and no payment', async () => {
    const made = await self(s.bar, [[s.crisps, 2]], 300)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await staffTab()).toMatchObject({ state: 'open', total_minor: 300, holder_name: 'Sam Holder', outlet_id: null })
    expect(await rows('SELECT state, self_served, sold_by, channel FROM bar_sales WHERE id = ?', made.body.saleId)).toEqual([{ state: 'awaiting_payment', self_served: 1, sold_by: holder.accountId, channel: 'self' }])
    const mine = (await send('GET', '/api/bar/my-tab', undefined, holder)).body
    expect(mine.tab).toMatchObject({ totalMinor: 300, limitMinor: 3000 })
    expect(mine.sales).toMatchObject([{ totalMinor: 300, selfServed: 1, items: '2 × Staff crisps' }])
  })

  it('refuses another outlet, an age claim the bar does not allow, and a charge past the limit (T-N13)', async () => {
    expect((await self(s.kiosk, [[s.crisps, 1]], 150)).body.code).toBe('bar.tab.not-self-service')
    expect((await self(s.bar, [[s.crisps, 1]], 150, true)).body.code).toBe('bar.tab.self-restricted')
    const over = await self(s.bar, [[s.crisps, 19]], 2850)
    expect(over.body.code).toBe('bar.tab.over-limit')
    expect((await staffTab())!.total_minor).toBe(300)
  })

  it('serves drinks that need an age check once the bar allows it, on the holder\'s own word', async () => {
    await commit(unit => changeSetting(unit.view(), 'bar.tabs.self-service-restricted', true, { reason: 'test', confirm: true }))
    expect((await self(s.bar, [[s.pint, 1]], 450)).body.code).toBe('bar.age-check.unanswered')
    const made = await self(s.bar, [[s.pint, 1]], 450, true)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await rows('SELECT outcome FROM bar_age_checks WHERE sale_id = ?', made.body.saleId)).toEqual([{ outcome: 'self_attested' }])
  })
})

describe('staff tabs at the till (T-I34)', () => {
  it('are found by name and charged at any bar till', async () => {
    const found = await send('GET', '/api/bar/tabs/staff?q=sam', undefined, seller)
    expect(found.body.tabs).toMatchObject([{ kind: 'staff', name: 'Sam Holder', totalMinor: 750 }])
    const charged = await send('POST', `/api/bar/tabs/${found.body.tabs[0].id}/charge`, basket(s.kiosk, [[s.crisps, 1]], 150), seller)
    expect(charged.status, JSON.stringify(charged.body)).toBe(200)
    expect((await staffTab())!.total_minor).toBe(900)
  })

  it('start for a person who may hold one, and never for anyone else', async () => {
    expect((await send('POST', '/api/bar/tabs/staff', { accountId: other.accountId }, seller)).body.code).toBe('bar.tab.not-holder')
    expect((await send('POST', '/api/bar/tabs/staff', { accountId: holder.accountId }, seller)).body.id).toBe((await staffTab())!.id)
  })

  it('give the holder a standing through bar.tab-holder, and no one else', async () => {
    expect(await inContext(() => fact('bar.tab-holder', person([], { accountId: holder.accountId })))).toBeTruthy()
    expect(await inContext(() => fact('bar.tab-holder', person([], { accountId: other.accountId })))).toBeFalsy()
  })
})

describe('a holder whose bar.tab.hold has ended (ruling 17)', () => {
  it('still sees what they owe, with no self-service, and nothing more goes on the tab', async () => {
    const id = newId('acc')
    await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Lee Leaver', 'invite', ?, ?)").bind(id, NOW, NOW).run()
    const roleId = newId('rol')
    await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Year role', 0, 0, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOW).run()
    await env.DB.prepare("INSERT INTO core_role_abilities (role_id, ability) VALUES (?, 'bar.tab.hold')").bind(roleId).run()
    await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, expires_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOW - 1000, NOW + DAY, NOW - 1000).run()
    const tabId = (await send('POST', '/api/bar/tabs/staff', { accountId: id }, seller)).body.id as string
    expect((await send('POST', `/api/bar/tabs/${tabId}/charge`, basket(s.kiosk, [[s.crisps, 1]], 150), seller)).status).toBe(200)

    setClock(NOW + 2 * DAY)
    const leaver = person([], { accountId: id, reassertedAt: NOW + 2 * DAY })
    const mine = await send('GET', '/api/bar/my-tab', undefined, leaver)
    expect(mine.status, JSON.stringify(mine.body)).toBe(200)
    expect(mine.body).toMatchObject({ tab: { id: tabId, totalMinor: 150 }, outlets: [] })
    expect(await inContext(() => owedCount.value(leaver))).toBe(1) // My bar tab stays in their menu
    expect(await inContext(() => owedCount.value(holder))).toBe(0)
    expect((await send('POST', `/api/bar/tabs/${tabId}/charge`, basket(s.kiosk, [[s.crisps, 1]], 150), seller)).body.code).toBe('bar.tab.holder-lost')
    expect((await send('POST', '/api/bar/tabs/staff', { accountId: id }, seller)).body.code).toBe('bar.tab.not-holder')
    setClock(NOW)
  })
})

describe('reminders for staff tabs', () => {
  const reminders = async () => (await rows<{ n: number }>("SELECT count(*) AS n FROM core_notifications WHERE type_key = 'bar.staff-tab-reminder' AND account_id = ?", holder.accountId))[0]!.n
  const run = () => commit(unit => (remind as unknown as (u: unknown) => Promise<void>)(unit.view()))

  it('remind the holder once the tab is old enough, once a day at most, then weekly', async () => {
    await run()
    expect(await reminders()).toBe(0)
    setClock(NOW + 31 * DAY)
    await run()
    await run()
    expect(await reminders()).toBe(1)
    setClock(NOW + 38 * DAY)
    await run()
    expect(await reminders()).toBe(2)
    setClock(NOW)
  })
})

describe('self-service the night after (week review ruling 1)', () => {
  it('tells a holder the bar is closed while last night\'s tabs are open, not to settle them', async () => {
    const outlet = await commit(async unit => addOutlet(unit.view(), { name: 'Late self bar', kind: 'bar', selfService: true }))
    const left = await send('POST', '/api/bar/tabs', { outletId: outlet, name: 'Late company' }, seller)
    expect(left.status, JSON.stringify(left.body)).toBe(200)
    setClock(NOW + DAY)
    try {
      const refused = await self(outlet, [[s.crisps, 1]], 150)
      expect(refused.body).toMatchObject({ code: 'bar.opening.stale', reason: 'The bar is closed until last night\'s tabs are settled.' })
    }
    finally {
      setClock(NOW)
    }
  })
})
