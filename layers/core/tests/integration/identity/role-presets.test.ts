// Two modules offering a preset with the same key (FH-4): the role the first made gains the second's
// abilities, once; a role the theatre made with that key is never touched.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { ensureModuleDefaults } from '../../../server/identity/defaults'
import { env, inContext, rows, setModule } from '../../../../../tests/integration/helpers'

const held = async (key: string) => (await rows<{ ability: string }>('SELECT a.ability FROM core_role_abilities a JOIN core_roles r ON r.id = a.role_id WHERE r.key = ? ORDER BY a.ability', key)).map(r => r.ability)

beforeAll(async () => {
  // The theatre already has its own committee member role, made by hand.
  await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, expiry_days, created_at) VALUES (?, 'committee-member', 'Committee', 0, 1, 0, 'days', 365, 0)").bind(newId('rol')).run()
  for (const id of ['spaces', 'productions']) {
    await setModule(id, true)
    await inContext(() => ensureModuleDefaults(id, 'acc_testenabler'))
  }
})

describe('presets two modules offer under one key', () => {
  it('gives the technical manager both modules\' abilities in one role', async () => {
    expect(await rows('SELECT count(*) AS n FROM core_roles WHERE key = \'technical-manager\'')).toEqual([{ n: 1 }])
    expect(await held('technical-manager')).toEqual(expect.arrayContaining(['spaces.booking.decide', 'spaces.bookable.manage', 'productions.position.manage', 'productions.risk-assessment.sign-off']))
  })

  it('leaves a role the theatre made alone, and offers each preset once', async () => {
    expect(await held('committee-member')).toEqual([])
    await inContext(() => ensureModuleDefaults('productions', 'acc_testenabler'))
    const before = await held('technical-manager')
    await env.DB.prepare('DELETE FROM core_role_abilities WHERE ability = ? AND role_id = (SELECT id FROM core_roles WHERE key = \'technical-manager\')').bind('productions.position.manage').run()
    expect(await inContext(() => ensureModuleDefaults('productions', 'acc_testenabler'))).toMatchObject({ roles: 0 })
    expect(await held('technical-manager')).toEqual(before.filter(a => a !== 'productions.position.manage'))
  })
})
