// UI-47: Productions' tab on a production replaces core's Credits for someone who may open the team,
// and is absent, leaving Credits as it was, for anyone else or with the module off.
import { afterAll, describe, expect, it } from 'vitest'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import { call, person, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({ 'GET /api/core/record-tabs': recordTabs })
const lead = person(['core.production.view', 'productions.team.view'])
const office = person(['core.production.view'])
const tabs = async (actor: ReturnType<typeof person>) => (await (await call(handle, 'GET', '/api/core/record-tabs?record=core.production&id=prd_people', { actor })).json() as { tabs: { id: string, replaces?: string }[] }).tabs

afterAll(() => setModule('productions', false))

describe('the People tab (UI-47)', () => {
  it('stands in for core\'s Credits for someone who may open the team', async () => {
    await setModule('productions', true)
    expect((await tabs(lead)).find(t => t.id === 'productions.team')).toMatchObject({ replaces: 'credits' })
  })

  it('is absent for someone who may not open the team, and with Productions off', async () => {
    expect((await tabs(office)).map(t => t.id)).not.toContain('productions.team')
    await setModule('productions', false)
    expect((await tabs(lead)).map(t => t.id)).not.toContain('productions.team')
  })
})
