// The bar's optional steps on "Get your theatre ready" (BAR-05): price lists of its own besides Standard,
// and sellers who may also take the money (07-settings-and-abilities).
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock } from '#kit'
import { holdersOf } from '#modules/core'
import { inContext, setModule, testAccess } from '../../../../tests/integration/helpers'
import { kitGrantsOf } from '../../../core/server/identity/grants'
import priceLists from '../../server/contributions/core.setup-step/price-lists'
import sellers from '../../server/contributions/core.setup-step/sellers'
import standardListener from '../../server/listeners/standard-price-list'
import { addPriceList } from '../../server/catalogue'

const NOW = Date.UTC(2026, 11, 2, 12) // not-policy: a test's moment

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}

const give = async (roleId: string, abilities: string[]) => {
  for (const a of abilities) await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, a).run()
}
const MONEY = ['payments.session.open', 'payments.attempt.attest']

/** A role with these abilities granted to the account, as holdersOf reads it. */
async function grant(accountId: string, abilities: string[]): Promise<string> {
  const roleId = newId('rol')
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Setup role', 0, 0, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOW).run()
  await give(roleId, abilities)
  await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), accountId, roleId, NOW - 1000, NOW - 1000).run()
  return roleId
}

/** An account that holds the given abilities through a role of its own; answers the role. */
async function account(abilities: string[]): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Bar volunteer', 'invite', ?, ?)").bind(id, NOW, NOW).run()
  return await grant(id, abilities)
}

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  // holdersOf asks for an account's grants with no grants on the actor, so they are read from the roles granted.
  setAccessProvider({ ...testAccess, grants: async actor => actor.grants?.length ? actor.grants : actor.accountId ? await kitGrantsOf(actor.accountId) : [] })
})
afterAll(() => setAccessProvider(testAccess))

describe('the price lists step', () => {
  it('is not done by the Standard list the bar makes for itself, and is done by a list the theatre adds', async () => {
    await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
    expect(await inContext(() => priceLists.done())).toBe(false)
    await commit(async unit => addPriceList(unit.view(), { name: 'Members' }))
    expect(await inContext(() => priceLists.done())).toBe(true)
  })
})

describe('the sellers step', () => {
  it('is done only when everyone who may sell may also open a till session and confirm a card payment', async () => {
    const volunteer = await account(['bar.sale.sell'])
    await account(['bar.sale.sell', ...MONEY])
    expect(await inContext(() => sellers.done())).toBe(false)
    await give(volunteer, ['payments.session.open'])
    expect(await inContext(() => sellers.done())).toBe(false)
    await give(volunteer, ['payments.attempt.attest'])
    // Sellers other test files left in the database take the money too, so only this file's volunteer decides.
    const [sell, opens, attests] = await inContext(() => Promise.all(['bar.sale.sell', ...MONEY].map(a => holdersOf(a))))
    for (const id of sell!.filter(id => !opens!.includes(id) || !attests!.includes(id))) await grant(id, MONEY)
    expect(await inContext(() => sellers.done())).toBe(true)
  })
})
