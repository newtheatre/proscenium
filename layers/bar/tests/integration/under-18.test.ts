// Under 18s at the bar (BAR-61, BAR-62; T-I37): drinks that need an age check never go on the staff
// tab of a holder under 18, and the till tells a seller under 18 that such a sale needs approval.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock, type Actor } from '#kit'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { kitGrantsOf } from '../../../core/server/identity/grants'
import menuGet from '../../server/api/bar/my-tab/menu.get'
import selfPost from '../../server/api/bar/my-tab/charge.post'
import staffPost from '../../server/api/bar/tabs/staff/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import tillMenuGet from '../../server/api/bar/till/menu.get'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 18) // not-policy: a test's moment
const handle = server({
  'GET /api/bar/my-tab/menu': menuGet,
  'POST /api/bar/my-tab/charge': selfPost,
  'POST /api/bar/tabs/staff': staffPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'GET /api/bar/till/menu': tillMenuGet,
})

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
/** An account holding the abilities through a role, and a day it turns 18 if one is given. */
async function account(name: string, abilities: string[], turns18On?: string): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(id, name, NOW, NOW).run()
  const roleId = newId('rol')
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Test role', 0, 0, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOW).run()
  for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
  await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), id, roleId, NOW - 1000, NOW - 1000).run()
  if (turns18On) await env.DB.prepare("INSERT INTO core_age_markers (account_id, turns_18_on, source, recorded_by, recorded_at) VALUES (?, ?, 'self', ?, ?)").bind(id, turns18On, id, NOW).run()
  return person(abilities, { accountId: id, reassertedAt: NOW })
}

const s = { bar: '', pint: '', cola: '' }
let seller: Actor
let youngSeller: Actor
let young: Actor
const basket = (lines: [string, number][], expectedTotalMinor: number, ageCheck?: 'not_needed') =>
  ({ outletId: s.bar, clientKey: newId('key'), lines: lines.map(([variantId, quantity]) => ({ variantId, quantity })), expectedTotalMinor, ageCheck })
const tabTotal = async () => (await rows<{ total_minor: number }>("SELECT total_minor FROM bar_tabs WHERE kind = 'staff' AND holder_account = ?", young.accountId))[0]?.total_minor

afterAll(() => setAccessProvider(testAccess))
beforeAll(async () => {
  // Whether someone still holds bar.tab.hold is read from their roles, as in the running site.
  setAccessProvider({ ...testAccess, grants: async actor => actor.grants?.length ? actor.grants : actor.accountId ? await kitGrantsOf(actor.accountId) : [] })
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  seller = await account('Ada Seller', ['bar.sale.sell', 'bar.tab.open'])
  youngSeller = await account('Yan Seller', ['bar.sale.sell', 'bar.tab.open'], '2027-06-01')
  young = await account('Kit Young', ['bar.tab.hold'], '2027-06-01')
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Young drinks' })
    s.pint = (await addProduct(v, { categoryId, name: 'Young lager', ageRestricted: true }, { name: 'Pint', amountMinor: 450 }, seller.accountId!)).variantId
    s.cola = (await addProduct(v, { categoryId, name: 'Young cola' }, { amountMinor: 200 }, seller.accountId!)).variantId
    s.bar = addOutlet(v, { name: 'Young bar', kind: 'bar', selfService: true })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.self-service-restricted', true, { reason: 'test', confirm: true }))
})

describe('a staff tab held by someone under 18 (BAR-61)', () => {
  it('is never offered those drinks in "My bar tab", and a claim to be old enough is refused', async () => {
    const menu = await send('GET', `/api/bar/my-tab/menu?outlet=${s.bar}`, undefined, young)
    expect(menu.body.categories.flatMap((c: { items: { variantId: string }[] }) => c.items.map(i => i.variantId))).toEqual([s.cola])
    expect(menu.body.restricted).toBe(false)
    const cola = await send('POST', '/api/bar/my-tab/charge', { basket: basket([[s.cola, 1]], 200) }, young)
    expect(cola.status, JSON.stringify(cola.body)).toBe(200)
    const self = await send('POST', '/api/bar/my-tab/charge', { basket: basket([[s.pint, 1]], 450), attested: true }, young)
    expect(self.body).toMatchObject({ code: 'bar.tab.under-18', reason: 'Drinks that need an age check can\'t go on your tab, as you\'re under 18.' })
    expect(await tabTotal()).toBe(200)
  })

  it('is refused a drink that needs an age check at the till, kindly, and takes a soft drink', async () => {
    const tab = await send('POST', '/api/bar/tabs/staff', { accountId: young.accountId }, seller)
    const refused = await send('POST', `/api/bar/tabs/${tab.body.id}/charge`, basket([[s.pint, 1]], 450, 'not_needed'), seller)
    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({ code: 'bar.tab.under-18', reason: 'Drinks that need an age check can\'t go on this tab, as its holder is under 18.', remedy: 'Soft drinks and snacks can still go on it.' })
    expect(await tabTotal()).toBe(200)
    const cola = await send('POST', `/api/bar/tabs/${tab.body.id}/charge`, basket([[s.cola, 1]], 200), seller)
    expect(cola.status, JSON.stringify(cola.body)).toBe(200)
    expect(await tabTotal()).toBe(400)
  })
})

describe('a seller under 18 (BAR-62)', () => {
  it('is told so by the till menu, and an adult seller is not', async () => {
    expect((await send('GET', `/api/bar/till/menu?outlet=${s.bar}`, undefined, youngSeller)).body.sellerUnderEighteen).toBe(true)
    expect((await send('GET', `/api/bar/till/menu?outlet=${s.bar}`, undefined, seller)).body.sellerUnderEighteen).toBe(false)
  })
})
