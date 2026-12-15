// What Training maps by default when it is switched on (part 6, preset mappings; TR-53, TR-58).
import { beforeAll, describe, expect, it } from 'vitest'
import { ensureModuleDefaults } from '../../../core/server/identity/defaults'
import { inContext, keptOff, rows, setModule } from '../../../../tests/integration/helpers'

beforeAll(async () => {
  await setModule('forms', true)
  await setModule('occupancy', true)
  await setModule('front-of-house', true)
  await setModule('training', true)
  await inContext(() => ensureModuleDefaults('front-of-house', 'acc_testenabler'))
  await inContext(() => ensureModuleDefaults('training', 'acc_testenabler'))
})

const mapped = async (fact: string) => (await rows<{ ability: string }>('SELECT ability FROM core_fact_abilities WHERE fact = ? AND pinned_record = \'\' AND ability LIKE \'training.%\' ORDER BY ability', fact)).map(r => r.ability)

describe('Training\'s default mappings', () => {
  it('lets every member see courses and book a place', async () => {
    expect(await mapped('core.member')).toEqual(['training.course.view', 'training.place.book'])
  })

  it.skipIf(keptOff('front-of-house'))('lets anyone on a rota take courses without being a member (TR-53)', async () => {
    expect(await mapped('front-of-house.rostered')).toEqual(['training.course.view', 'training.place.book'])
  })

  it('lets a course\'s trainers record sign-offs and run its sessions', async () => {
    expect(await mapped('training.course-trainer')).toEqual(['training.course.view', 'training.session.run', 'training.sign-off.record', 'training.teaching.view'])
  })
})
