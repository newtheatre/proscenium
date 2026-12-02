// COM-19 (part 4): the audience-source point, the four sources Communications declares that rest on
// core and identity alone, their parameters, paging in a stable order, and a source whose module is off.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import { identityAccess } from '../../../core/server/identity/access'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addCredit from '../../../core/server/api/core/productions/[id]/credits/index.post'
import { listTerms } from '../../../core/server/vocabularies/service'
import { inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { audienceSource, audienceSources, checkParams } from '../../server/services'
import { pageOfAccounts } from '../../server/sources'
import donors from '../../../fundraising/server/contributions/communications.audience-source/donors'
import bodyMembers from '../../../governance/server/contributions/communications.audience-source/body-members'
import postHolders from '../../../governance/server/contributions/communications.audience-source/post-holders'

const handle = server({ 'POST /api/core/productions': createProduction, 'POST /api/core/productions/:id/credits': addCredit })
const editor = person(['core.production.create', 'core.production.edit', 'core.production.view'])
const post = async (path: string, body: object) => {
  const r = await handle(new Request(`https://test${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(editor) }, body: JSON.stringify(body) }))
  expect(r.status).toBe(200)
  return await r.json() as { id: string }
}

const AT = Date.now()
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, name, AT, AT)
  return id
}
async function grant(accountId: string, roleId: string): Promise<void> {
  await rows('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)', newId('gra'), accountId, roleId, AT - 1000, AT - 1000)
}

let ada: string, ben: string, cal: string, role: string

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
  ;[ada, ben, cal] = [await account('Ada'), await account('Ben'), await account('Cal')]
  role = newId('rol')
  await rows('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, \'comms-crew\', \'Crew\', 0, 1, 0, \'none\', ?)', role, AT)
  await rows('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, \'core.production.view\')', role)
  await grant(ada, role)
  await grant(ben, role)
})
afterAll(() => setAccessProvider(testAccess))

const subjects = async (key: string, params: Record<string, string | number | undefined>) => inContext(async () => {
  const source = await audienceSource(key)
  const page = await source.page(checkParams(source, params), null)
  return { count: await source.count(params), ids: page.subjects.map(s => 'accountId' in s ? s.accountId : s.email).sort(), next: page.next }
})

describe('the audience-source point (COM-19)', () => {
  it('lists Communications\' own sources with their side, notices and ability', async () => {
    const sources = await inContext(() => audienceSources('members'))
    expect(sources.map(s => s.key)).toEqual(expect.arrayContaining(['communications.production-team', 'communications.role-holders', 'communications.ability-holders', 'communications.members']))
    expect(sources.find(s => s.key === 'communications.production-team')).toMatchObject({ module: 'communications', side: 'members', notices: true, ability: 'core.production.view', abilityOn: 'production' })
    // A list's subscribers are on the list's side, so that source is offered on both.
    expect((await inContext(() => audienceSources('audience'))).filter(s => s.module === 'communications').map(s => s.key)).toEqual(['communications.list-subscribers'])
  })

  it('reads role holders, ability holders and members, as accounts and nothing else', async () => {
    setAccessProvider(identityAccess)
    expect(await subjects('communications.role-holders', { role })).toEqual({ count: 2, ids: [ada, ben].sort(), next: null })
    expect(await subjects('communications.ability-holders', { ability: 'core.production.view' })).toMatchObject({ ids: expect.arrayContaining([ada, ben]) })
    expect((await subjects('communications.ability-holders', { ability: 'core.production.view' })).ids).not.toContain(cal)
    expect((await subjects('communications.members', {})).ids).toEqual(expect.arrayContaining([ada, ben]))
    expect((await subjects('communications.members', {})).ids).not.toContain(cal)
    setAccessProvider(testAccess)
  })

  it('reads a production\'s team from its credits', async () => {
    const { id: production } = await post('/api/core/productions', { title: 'Audience test', kind: 'own' })
    const cast = (await inContext(() => listTerms('core.credit-section'))).find(t => t.slug === 'cast')!.id
    await post(`/api/core/productions/${production}/credits`, { creditedName: 'Cal', role: 'Hamlet', sectionTermId: cast, accountId: cal })
    expect(await subjects('communications.production-team', { production })).toEqual({ count: 1, ids: [cal], next: null })
  })

  it('refuses missing, wrong and unknown parameters, and an unknown ability', async () => {
    const refusal = (key: string, params: Record<string, string | number | undefined>) => subjects(key, params).catch(e => (e as { code?: string }).code)
    expect(await refusal('communications.role-holders', {})).toBe('communications.source.parameter')
    expect(await refusal('communications.role-holders', { role: 3 })).toBe('communications.source.parameter')
    expect(await refusal('communications.members', { extra: 'x' })).toBe('communications.source.parameter')
    expect(await refusal('communications.ability-holders', { ability: 'nobody.can' })).toBe('communications.source.parameter')
    expect(await refusal('communications.ability-holders', { ability: 'core.production.view', recordType: 'core.production' })).toBe('communications.source.parameter')
    expect(await refusal('nobody.source', {})).toBe('communications.source.unavailable')
  })

  it('asks for an ability from the list, and other modules name their own parameters (review U2, U3)', async () => {
    const holders = await inContext(() => audienceSource('communications.ability-holders'))
    expect(holders.parameters.ability).toMatchObject({ kind: 'ability' })
    expect(await inContext(() => checkParams(holders, { ability: 'core.production.view' }))).toEqual({ ability: 'core.production.view' })
    const labels = (source: { parameters: Record<string, { label?: string }> }) => Object.values(source.parameters).map(p => p.label)
    expect(labels(donors)).toEqual(['fundraising.audience.parameters.fund', 'fundraising.audience.parameters.campaign', 'fundraising.audience.parameters.months'])
    expect(labels(bodyMembers)).toEqual(['governance.audiences.parameters.body'])
    expect(labels(postHolders)).toEqual(['governance.audiences.parameters.post'])
  })

  it('pages account ids in id order, each page after the cursor', () => {
    const ids = Array.from({ length: 1203 }, (_, i) => `acc_${String(i).padStart(5, '0')}`).reverse()
    const first = pageOfAccounts(ids, null)
    expect(first.subjects.length).toBe(500)
    expect(first.next).toBe('acc_00499')
    const second = pageOfAccounts(ids, first.next)
    expect(second.subjects[0]).toEqual({ accountId: 'acc_00500' })
    const third = pageOfAccounts(ids, second.next)
    expect(third.subjects.length).toBe(203)
    expect(third.next).toBeNull()
  })

  it('offers none of its sources while the module is off', async () => {
    await setModule('communications', false)
    expect(await inContext(() => audienceSources())).not.toContainEqual(expect.objectContaining({ module: 'communications' }))
    expect(await subjects('communications.members', {}).catch(e => (e as { code?: string }).code)).toBe('communications.source.unavailable')
    await setModule('communications', true)
  })
})
