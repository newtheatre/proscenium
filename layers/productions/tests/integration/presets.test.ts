// Part 6's preset roles: a production lead runs one production; a committee member reads them all.
import { beforeAll, describe, expect, it } from 'vitest'
import { usePoint } from '#kit'
import { ensureModuleDefaults } from '../../../core/server/identity/defaults'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'

type Preset = { id: string, key: string, abilities: string[] }

beforeAll(async () => {
  await setModule('productions', true)
  await inContext(() => ensureModuleDefaults('productions', 'acc_testenabler'))
})

describe('preset roles (part 6)', () => {
  it('offers a production lead and a committee member with part 6\'s abilities', async () => {
    const presets = await inContext(async () => (await usePoint<Preset>('core.role-preset')).filter(p => p.module === 'productions').map(p => p.value))
    const of = (key: string) => presets.find(p => p.key === key)?.abilities
    expect(of('production-lead')).toEqual(['productions.team.manage', 'productions.task.manage', 'productions.licence.manage', 'productions.report.view'])
    expect(of('committee-member')).toEqual(['productions.team.view', 'productions.task.view', 'productions.licence.view', 'productions.report.view'])
  })

  it('makes the production lead a role holding them and what they imply', async () => {
    const held = (await rows<{ ability: string }>('SELECT a.ability FROM core_role_abilities a JOIN core_roles r ON r.id = a.role_id WHERE r.key = \'production-lead\' ORDER BY a.ability')).map(r => r.ability)
    expect(held).toEqual(expect.arrayContaining(['productions.team.manage', 'productions.team.view', 'productions.task.manage', 'productions.task.view', 'productions.licence.manage', 'productions.licence.view', 'productions.report.view']))
  })
})
