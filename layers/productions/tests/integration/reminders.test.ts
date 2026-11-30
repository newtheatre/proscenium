// Part 8, reminders (PD-19): one reminder a day per owner listing every open task of theirs due within
// the setting, and the leads' digest on the days the settings choose.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import { identityAccess } from '../../../core/server/identity/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import { env, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import tasksPost from '../../server/api/productions/[id]/tasks/index.post'
import tickPost from '../../server/api/productions/[id]/tasks/[task]/tick.post'
import { remindTasks, sendDigest } from '../../server/reminders'
import { remindMaterials, remindReturns } from '../../server/returns'
import returnsOverdue from '../../server/contributions/core.health-check/returns-overdue'
import materialsOverdue from '../../server/contributions/core.health-check/materials-overdue'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/productions/:id/team': teamPost,
  'POST /api/productions/:id/tasks': tasksPost,
  'POST /api/productions/:id/tasks/:task/tick': tickPost,
})
const staff = person(['core.production.create', 'productions.team.manage', 'productions.task.manage'])
const MONDAY = Date.UTC(2026, 11, 7, 9)
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`

async function req<T = any>(method: string, path: string, body?: object): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(staff), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, Date.now()).run()
  return id
}
const run = (write: (unit: UnitView) => Promise<unknown>) => inContext(async () => {
  const unit = createUnit()
  await write(unit.view())
  await unit.commit()
})
const setting = (key: string, value: unknown) => run(unit => changeSetting(unit, key, value, { reason: 'test', confirm: true }))
const told = (type: string, accountId: string) => rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ?', type, accountId)
const listOf = (payload: string) => (JSON.parse(payload) as { variables?: { list: string }, list?: string }).variables?.list ?? JSON.parse(payload).list as string
let n = 0
async function production(): Promise<string> {
  const { body } = await req('POST', '/api/core/productions', { title: `Reminders ${++n}`, kind: 'own' })
  return body.id
}
async function join(productionId: string, accountId: string, lead: boolean): Promise<string> {
  const positionId = (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE lead = ? AND per_character = 0 ORDER BY sort LIMIT 1', lead ? 1 : 0))[0]!.id
  expect((await req('POST', `/api/productions/${productionId}/team`, { accountId, positionId, credit: false })).status).toBe(200)
  return positionId
}
async function add(productionId: string, title: string, dueOn: string, owner: { ownerPositionId?: string, ownerAccountId?: string }): Promise<string> {
  const made = await req('POST', `/api/productions/${productionId}/tasks`, { title, dueOn, ...owner })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body.id
}

beforeAll(async () => {
  setClock(MONDAY)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({}) })
  await setModule('productions', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await run(unit => seed({ payload: { moduleId: 'productions' } } as never, unit))
})
afterAll(() => setAccessProvider(testAccess))
beforeEach(() => {
  setClock(MONDAY)
  resetRateLimits()
})

describe('reminders (PD-19)', () => {
  it('sends one reminder a day listing every open task the owner has due within the setting', async () => {
    const [ana, lead] = [await account('Ana'), await account('Lee')]
    const productionId = await production()
    await join(productionId, lead, true)
    const position = await join(productionId, ana, false)
    for (const [title, due] of [['Order paint', 5], ['Book van', 7], ['Hang lights', 9], ['Print scripts', 10]] as const)
      await add(productionId, title, day(due), { ownerPositionId: position })
    await add(productionId, 'Thank the crew', day(8), { ownerAccountId: ana })
    await add(productionId, 'Later', day(20), { ownerPositionId: position })
    const done = await add(productionId, 'Already done', day(8), { ownerPositionId: position })
    expect((await req('POST', `/api/productions/${productionId}/tasks/${done}/tick`, { to: 'done' })).status).toBe(200)

    await run(remindTasks)
    await run(remindTasks)
    const sent = await told('productions.task.reminder', ana)
    expect(sent).toHaveLength(1)
    const list = listOf(sent[0]!.payload)
    expect(list.split('\n')).toHaveLength(5)
    expect(list).toContain('Order paint')
    expect(list).toContain('overdue since')
    expect(list).not.toContain('Later')
    expect(list).not.toContain('Already done')
    expect(await told('productions.task.reminder', lead)).toHaveLength(0)

    setClock(MONDAY + 86_400_000)
    await run(remindTasks)
    expect(await told('productions.task.reminder', ana)).toHaveLength(2)
  })

  it('sends nothing with the reminder period at 0', async () => {
    const ben = await account('Ben')
    const productionId = await production()
    await add(productionId, 'Due today', day(7), { ownerAccountId: ben })
    await join(productionId, ben, false)
    await setting('productions.tasks.remind-before', 0)
    await run(remindTasks)
    expect(await told('productions.task.reminder', ben)).toHaveLength(0)
    await setting('productions.tasks.remind-before', 3 * 86_400)
  })
})

describe('the leads\' digest (PD-19)', () => {
  it('goes weekly on the day set, daily, or never, to leads with anything overdue or coming', async () => {
    const [lead, idle] = [await account('Lena'), await account('Ian')]
    const productionId = await production()
    await join(productionId, lead, true)
    await add(productionId, 'Overdue thing', day(1), { ownerAccountId: lead })
    await add(productionId, 'Coming thing', day(12), { ownerAccountId: lead })
    await add(productionId, 'Far off', day(30), { ownerAccountId: lead })
    const quiet = await production()
    await join(quiet, idle, true)

    await run(sendDigest)
    const weekly = await told('productions.task.digest', lead)
    expect(weekly).toHaveLength(1)
    const list = listOf(weekly[0]!.payload)
    expect(list).toContain('1 overdue:')
    expect(list).toContain('Coming thing')
    expect(list).not.toContain('Far off')
    expect(await told('productions.task.digest', idle)).toHaveLength(0)

    setClock(MONDAY + 86_400_000)
    await run(sendDigest)
    expect(await told('productions.task.digest', lead)).toHaveLength(1)
    await setting('productions.tasks.digest', 'daily')
    await run(sendDigest)
    expect(await told('productions.task.digest', lead)).toHaveLength(2)
    setClock(MONDAY + 2 * 86_400_000)
    await setting('productions.tasks.digest', 'off')
    await run(sendDigest)
    expect(await told('productions.task.digest', lead)).toHaveLength(2)
    await setting('productions.tasks.digest', 'weekly')
  })
})

async function licenceManager(name: string): Promise<string> {
  const id = await account(name)
  await rows('UPDATE core_accounts SET first_signed_in_at = 0 WHERE id = ?', id)
  const roleId = newId('rol')
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Licences\', 0, 1, 0, \'none\', 0)').bind(roleId, `role-${roleId.slice(-10)}`).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'productions.licence.manage\')').bind(roleId).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', 0, \'acc_testgranter\', 0)').bind(newId('gra'), id, roleId).run()
  return id
}
async function licence(productionId: string, returnDueOn: string | null): Promise<string> {
  const id = newId('plic')
  await rows('INSERT INTO productions_licences (id, production_id, work_title, kind, state, applied_on, decided_on, fee_basis, royalty_bp, royalty_measure, currency, return_due_on, created_at, updated_at) VALUES (?, ?, \'Work\', \'performance\', \'granted\', \'2026-10-01\', \'2026-10-08\', \'royalty\', 1000, \'box-office.gross\', \'GBP\', ?, 0, 0)', id, productionId, returnDueOn)
  return id
}
const material = (licenceId: string, description: string, dueBackOn: string, returnedOn: string | null = null) =>
  rows('INSERT INTO productions_licence_materials (id, licence_id, description, quantity, due_back_on, returned_on, created_at, updated_at) VALUES (?, ?, ?, 2, ?, ?, 0, 0)', newId('plmt'), licenceId, description, dueBackOn, returnedOn)
// Who holds licence.manage is answered by the real grants, not the test header.
async function asGranted(write: (unit: UnitView) => Promise<unknown>) {
  setAccessProvider(identityAccess)
  try {
    await run(write)
  }
  finally {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({}) })
  }
}
const health = (c: { check: () => Promise<{ state: string, sentence: string }> }) => inContext(() => c.check())

describe('royalty returns and hired materials (PD-25)', () => {
  it('tells licence managers of a return three days before and on the day, and lists materials due back within the reminder period', async () => {
    const manager = await licenceManager('Lou Licences')
    const soon = await production()
    const later = await production()
    await licence(soon, day(10))
    const hired = await licence(later, day(20))
    await material(hired, 'Vocal scores', day(9))
    await material(hired, 'Band parts', day(30))
    await material(hired, 'Scripts', day(8), day(6))

    await asGranted(unit => remindReturns(unit))
    const returns = await told('productions.licence.return-due', manager)
    expect(returns.map(r => JSON.parse(r.payload).variables ?? JSON.parse(r.payload))).toEqual([expect.objectContaining({ when: 'on Thu 10 December' })])
    setClock(Date.UTC(2026, 11, 10, 9))
    await asGranted(unit => remindReturns(unit))
    expect((await told('productions.licence.return-due', manager)).map(r => (JSON.parse(r.payload).variables ?? JSON.parse(r.payload)).when)).toEqual(['on Thu 10 December', 'today'])

    setClock(MONDAY)
    await asGranted(unit => remindMaterials(unit))
    const list = listOf((await told('productions.materials.due-back', manager))[0]!.payload)
    expect(list).toContain('Vocal scores (x2')
    expect(list).not.toContain('Band parts')
    expect(list).not.toContain('Scripts')
  })

  it('shows overdue returns and materials on the health check', async () => {
    setClock(Date.UTC(2027, 0, 20, 9))
    const late = await production()
    const lic = await licence(late, '2027-01-18')
    await material(lic, 'Rehearsal scripts', '2027-01-19')
    expect(await health(returnsOverdue)).toMatchObject({ state: 'warning', sentence: expect.stringContaining('due 2027-01-18') })
    expect(await health(materialsOverdue)).toMatchObject({ state: 'warning', sentence: expect.stringContaining('Rehearsal scripts') })
    await rows('UPDATE productions_licence_materials SET returned_on = \'2027-01-20\' WHERE licence_id = ?', lic)
    expect((await health(materialsOverdue)).sentence).not.toContain('Rehearsal scripts')
  })
})
