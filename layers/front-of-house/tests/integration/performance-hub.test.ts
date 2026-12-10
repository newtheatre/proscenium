// UI-48: a performance's page offers its rota and, in its Reports tab, its night report, to whoever
// may open them on that performance and to nobody else.
import { beforeAll, describe, expect, it } from 'vitest'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import { call, person, server } from '../../../../tests/integration/helpers'
import { performance, ready, type Made } from './stage'

const handle = server({ 'GET /api/core/record-tabs': recordTabs })
type Tab = { id: string, within?: string }
const tabs = async (id: string, actor: ReturnType<typeof person>): Promise<Tab[]> =>
  ((await (await call(handle, 'GET', `/api/core/record-tabs?record=core.performance&id=${id}`, { actor })).json()) as { tabs: Tab[] }).tabs
const ids = async (id: string, actor: ReturnType<typeof person>) => (await tabs(id, actor)).map(t => t.id)
const on = (made: Made, abilities: string[]) => person([], { grants: abilities.map(ability => ({ ability, record: { type: 'core.performance', id: made.id }, via: 'role' })) })

let tonight: Made
let other: Made
beforeAll(async () => {
  await ready()
  tonight = await performance()
  other = await performance()
})

describe('the Rota tab on a performance (UI-48)', () => {
  it('is offered to someone who may view shifts on that performance, and not on another', async () => {
    const viewer = on(tonight, ['front-of-house.shift.view'])
    expect(await ids(tonight.id, viewer)).toContain('front-of-house.rota')
    expect(await ids(other.id, viewer)).not.toContain('front-of-house.rota')
  })
  it('is a tab of its own, and absent for someone without the ability', async () => {
    expect((await tabs(tonight.id, person(['front-of-house.shift.manage']))).find(t => t.id === 'front-of-house.rota')).toEqual(expect.not.objectContaining({ within: expect.anything() }))
    expect(await ids(tonight.id, person(['front-of-house.shift.sign-up']))).not.toContain('front-of-house.rota')
  })
})

describe('the night report on a performance (UI-48)', () => {
  it('is drawn in the Reports tab for someone who may read night reports', async () => {
    const found = (await tabs(tonight.id, person(['front-of-house.night-report.view']))).find(t => t.id === 'front-of-house.night-report')
    expect(found).toMatchObject({ within: 'reports' })
  })
  it('is offered to someone who may write that night\'s report, and not another night\'s', async () => {
    const lead = on(tonight, ['front-of-house.night-report.write'])
    expect(await ids(tonight.id, lead)).toContain('front-of-house.night-report')
    expect(await ids(other.id, lead)).not.toContain('front-of-house.night-report')
  })
  it('is absent for someone who may only view shifts', async () => {
    expect(await ids(tonight.id, person(['front-of-house.shift.view']))).not.toContain('front-of-house.night-report')
  })
})
