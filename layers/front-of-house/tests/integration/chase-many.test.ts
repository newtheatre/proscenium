// The daily chases at scale (FH-29, FH-33): every action owner and every unsigned night is told in
// one unit, however many there are, rather than the unit refusing and nobody hearing anything.
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock } from '#kit'
import { chaseActions } from '../../server/incidents'
import { chaseReports } from '../../server/reports'
import { env, inContext, person, rows, testAccess } from '../../../../tests/integration/helpers'
import { notes, performance, ready, req } from './stage'

const MANY = 30
const holders = new Map<string, string>()
beforeAll(async () => {
  await ready()
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId && holders.has(actor.accountId) ? [{ ability: holders.get(actor.accountId)!, via: 'role' }] : actor.grants ?? []) as never })
})
afterAll(() => setAccessProvider(testAccess))
afterEach(() => setClock(undefined))

const run = <T>(fn: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})

/** A real account holding one ability across the site, so holdersOf finds it. */
async function holder(ability: string): Promise<string> {
  const accountId = newId('acc')
  const roleId = newId('rol')
  const at = Date.now()
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Hana Holder\', \'self\', ?, ?)').bind(accountId, at, at).run()
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Chased\', 0, 1, 0, \'none\', ?)').bind(roleId, `chased-${roleId.slice(-8)}`, at).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, ability).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), accountId, roleId, at - 1000, at - 1000).run()
  holders.set(accountId, ability)
  return accountId
}

it('reminds the owner of every action due tomorrow, once each', async () => {
  const owner = await holder('front-of-house.incident.manage')
  const r = person(['front-of-house.incident.manage', 'front-of-house.incident.report'])
  const made = await req('POST', '/api/front-of-house/incidents', { kind: 'incident', occurredAt: Date.now() - 600_000, whatHappened: 'A patron slipped on the foyer stairs.', whereNote: 'Foyer stairs' }, r)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const due = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  for (let i = 0; i < MANY; i++) {
    const added = await req('POST', `/api/front-of-house/incidents/${made.body.incidentId}/actions`, { what: `Check stair ${i}`, ownerId: owner, dueOn: due }, r)
    expect(added.status, JSON.stringify(added.body)).toBe(200)
  }
  expect(await run(unit => chaseActions(unit))).toBe(MANY)
  expect(await notes('front-of-house.action-due', owner)).toHaveLength(MANY)
  await run(unit => chaseActions(unit))
  expect(await notes('front-of-house.action-due', owner)).toHaveLength(MANY)
})

it('tells those who sign off about every night still unsigned', async () => {
  const signer = await holder('front-of-house.night-report.sign-off')
  const nights: string[] = []
  for (let i = 0; i < MANY; i++) nights.push((await performance()).id)
  const at = Date.now()
  for (const id of nights)
    await env.DB.prepare('INSERT INTO front_of_house_night_reports (id, performance_id, state, created_at, updated_at) VALUES (?, ?, \'draft\', ?, ?)').bind(newId('nrp'), id, at, at).run()
  setClock(Date.UTC(2028, 5, 1, 9))
  expect(await run(unit => chaseReports(unit))).toBe(MANY)
  const told = await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'front-of-house.night-report-unsigned\' AND account_id = ?', signer)
  expect(told[0]!.n).toBe(MANY)
})

it('chases an unsigned night once per theatre day, not once per UTC day', async () => {
  const signer = await holder('front-of-house.night-report.sign-off')
  const id = (await performance()).id
  const at = Date.now()
  await env.DB.prepare('INSERT INTO front_of_house_night_reports (id, performance_id, state, created_at, updated_at) VALUES (?, ?, \'draft\', ?, ?)').bind(newId('nrp'), id, at, at).run()
  const told = async () => (await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'front-of-house.night-report-unsigned\' AND account_id = ?', signer))[0]!.n
  setClock(Date.UTC(2028, 5, 1, 23, 30))
  await run(unit => chaseReports(unit))
  const first = await told()
  expect(first).toBeGreaterThan(0)
  setClock(Date.UTC(2028, 5, 2, 8))
  await run(unit => chaseReports(unit))
  expect(await told()).toBe(first)
})
