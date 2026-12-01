// Who may sell at an outlet (BAR-23; T-I31): a seller who meets the outlet's requirement sells, one who
// does not is refused with the source's reason and the till says so first; a manager allows one seller
// for one opening, never themselves, and it is audited; a switched-off source counts as met.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor } from '#kit'
import { cancelIntent, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { members } from '../../../../tests/fixtures/modules/seats/server/contributions/core.requirement/seats'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import menuGet from '../../server/api/bar/till/menu.get'
import outletPatch from '../../server/api/bar/outlets/[id]/index.patch'
import allowPost from '../../server/api/bar/outlets/[id]/allow.post'
import closePost from '../../server/api/bar/openings/[id]/close.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const NOW = Date.UTC(2026, 10, 30, 20) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'GET /api/bar/till/menu': menuGet,
  'PATCH /api/bar/outlets/:id': outletPatch,
  'POST /api/bar/outlets/:id/allow': allowPost,
  'POST /api/bar/openings/:id/close': closePost,
})
const selling = ['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell']
const member = person(selling, { reassertedAt: NOW })
const stranger = person(selling, { reassertedAt: NOW })
const manager = person([...selling, 'bar.outlet.manage', 'bar.sale.override-requirement', 'bar.opening.manage'], { reassertedAt: NOW })
// Meets the requirement but may not sell at all.
const onlooker = person(['payments.session.open'], { reassertedAt: NOW })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(method: 'GET' | 'POST' | 'PATCH', path: string, body: unknown, actor: Actor) {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', crisps: '' }
const intents: string[] = []
async function sell(actor: Actor) {
  const made = await send('POST', '/api/payments/till/sale', { panels: [{ basket: 'bar', input: { outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity: 1 }], expectedTotalMinor: 150 } }] }, actor)
  if (made.body.intentId) intents.push(made.body.intentId)
  return made
}
const verdict = async (actor: Actor) => (await send('GET', `/api/bar/till/menu?outlet=${s.outlet}`, undefined, actor)).body.seller
const opening = async () => (await rows<{ id: string }>("SELECT id FROM bar_openings WHERE outlet_id = ? AND state = 'open'", s.outlet))[0]?.id

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar', 'seats']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Requirement snacks' })
    s.crisps = (await addProduct(v, { categoryId, name: 'Requirement crisps' }, { amountMinor: 150 }, manager.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Members bar', kind: 'bar' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  for (const who of [member, stranger, manager, onlooker]) await commit(unit => openSession(unit.view(), { accountId: who.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await commit(unit => ensureSystemAccounts(unit.view(), 'bar'))
  for (const who of [member, manager, onlooker]) members.add(who.accountId!)
})
afterAll(() => setModule('seats', true))

describe('an outlet\'s sell requirement (T-I31)', () => {
  it('is set from the outlet, and a reference nobody knows is refused', async () => {
    expect((await send('PATCH', `/api/bar/outlets/${s.outlet}`, { sellRequirement: 'nobody:thing' }, manager)).body.code).toBe('bar.outlet.requirement-unknown')
    const set = await send('PATCH', `/api/bar/outlets/${s.outlet}`, { sellRequirement: 'seats:member' }, manager)
    expect(set.status, JSON.stringify(set.body)).toBe(200)
    expect(await rows('SELECT sell_requirement AS ref FROM bar_outlets WHERE id = ?', s.outlet)).toEqual([{ ref: 'seats:member' }])
    const audit = await rows<{ changes: string }>("SELECT changes FROM core_audit WHERE record_type = 'bar.outlet' AND record_id = ? AND changes IS NOT NULL", s.outlet)
    expect(JSON.parse(audit[0]!.changes)).toEqual([{ field: 'sellRequirement', from: null, to: 'seats:member' }])
  })

  it('lets a seller who meets it sell, and says so at the till', async () => {
    expect(await verdict(member)).toMatchObject({ required: true, met: true, unavailable: false })
    const made = await sell(member)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
  })

  it('refuses one who does not, with the source\'s reason, and the till says so before a sale', async () => {
    expect(await verdict(stranger)).toMatchObject({ required: true, met: false, reason: 'We could not find that membership.' })
    const refused = await sell(stranger)
    expect(refused.status).toBe(403)
    expect(refused.body).toMatchObject({ code: 'bar.sale.requirement-not-met', reason: 'We could not find that membership.' })
  })

  it('sells nothing on the requirement alone, without the ability to sell', async () => {
    expect((await sell(onlooker)).status).toBe(403)
  })

  it('lets a manager allow a seller for this opening, audited, and never themselves', async () => {
    const openingId = await opening()
    expect(openingId).toBeTruthy()
    expect((await send('POST', `/api/bar/outlets/${s.outlet}/allow`, { accountId: manager.accountId }, manager)).body.code).toBe('bar.override.self')
    expect((await send('POST', `/api/bar/outlets/${s.outlet}/allow`, { accountId: stranger.accountId }, member)).status).toBe(403)
    const allowed = await send('POST', `/api/bar/outlets/${s.outlet}/allow`, { accountId: stranger.accountId }, manager)
    expect(allowed.status, JSON.stringify(allowed.body)).toBe(200)
    expect(allowed.body).toEqual({ openingId })
    expect((await send('POST', `/api/bar/outlets/${s.outlet}/allow`, { accountId: stranger.accountId }, manager)).body.code).toBe('bar.override.done')
    expect(await verdict(stranger)).toMatchObject({ met: true, overridden: true })
    expect((await sell(stranger)).status).toBe(200)
    const audit = await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE record_type = 'bar.outlet' AND record_id = ? AND detail LIKE '%allowed%'", s.outlet)
    expect(JSON.parse(audit[0]!.detail)).toEqual({ allowed: stranger.accountId, openingId })
  })

  it('ends the allowance with the opening, and refuses an allowance while closed', async () => {
    for (const intent of intents.splice(0)) await commit(unit => cancelIntent(unit.view(), intent))
    const closed = await send('POST', `/api/bar/openings/${await opening()}/close`, {}, manager)
    expect(closed.status, JSON.stringify(closed.body)).toBe(200)
    expect(await verdict(stranger)).toMatchObject({ met: false, overridden: false })
    expect((await send('POST', `/api/bar/outlets/${s.outlet}/allow`, { accountId: stranger.accountId }, manager)).body.code).toBe('bar.override.not-trading')
  })

  it('counts a switched-off source as met, and the till says why', async () => {
    await setModule('seats', false)
    expect(await verdict(stranger)).toMatchObject({ required: true, met: true, unavailable: true })
    expect((await sell(stranger)).status).toBe(200)
  })
})
