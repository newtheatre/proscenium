// UI-48: a performance's page offers that night's Tickets to whoever may set its sales up, and its
// Door list to whoever may admit at its door, on that performance and nowhere else.
import { beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import { call, person, server } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, type House } from './stage'

const handle = server({ 'GET /api/core/record-tabs': recordTabs })
type Tab = { id: string, within?: string }
const tabs = async (id: string, actor: ReturnType<typeof person>): Promise<string[]> =>
  ((await (await call(handle, 'GET', `/api/core/record-tabs?record=core.performance&id=${id}`, { actor })).json()) as { tabs: Tab[] }).tabs.map(t => t.id)
const on = (h: House, abilities: string[]) => person([], { grants: abilities.map(ability => ({ ability, record: { type: 'core.performance', id: h.performanceId }, via: 'role' })) })

let tonight: House
let other: House
beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  tonight = await house(40)
  other = await house(40)
})

describe('the Tickets tab on a performance (UI-48)', () => {
  it('is offered to someone who may set up that night\'s sales, and not on another night', async () => {
    const seller = on(tonight, ['box-office.performance.manage'])
    expect(await tabs(tonight.performanceId, seller)).toContain('box-office.performance')
    expect(await tabs(other.performanceId, seller)).not.toContain('box-office.performance')
  })
  it('is absent for someone who may only admit at the door', async () => {
    expect(await tabs(tonight.performanceId, person(['box-office.ticket.admit']))).not.toContain('box-office.performance')
  })
})

describe('the Door list tab on a performance (UI-48)', () => {
  it('is offered to someone who may admit at that night\'s door, and not on another night', async () => {
    const steward = on(tonight, ['box-office.ticket.admit'])
    expect(await tabs(tonight.performanceId, steward)).toContain('box-office.door')
    expect(await tabs(other.performanceId, steward)).not.toContain('box-office.door')
  })
  it('is absent for someone who may only set up sales', async () => {
    expect(await tabs(tonight.performanceId, person(['box-office.performance.manage']))).not.toContain('box-office.door')
  })
})
