// Showing the way counts a grant or fact held on any record (F-38): a lead on one department sees
// the menu entry and the card. Every action check stays on its record.
import { afterEach, describe, expect, it } from 'vitest'
import { can, setAccessProvider } from '#kit/access'
import { newId } from '#kit/ids'
import { mayOpen } from '../../layers/core/server/interface/navigation'
import { performers } from '../fixtures/modules/seats/server/facts/performer'
import { inContext, person, testAccess } from './helpers'

const performance = { type: 'seats.performance', id: newId('prf') }
const onePerformance = person([], { grants: [{ ability: 'seats.orders.sell', record: performance, via: 'grant:one-performance' }] })

afterEach(() => setAccessProvider(testAccess))

describe('a record-scoped grant', () => {
  it('counts on any record when asked to show the way, recorded as that grant', async () => {
    expect(await inContext(() => can(onePerformance, 'seats.orders.sell', undefined, { anyRecord: true }), onePerformance)).toEqual({ allowed: true, by: 'grant:one-performance' })
  })
  it('shows the menu entry and the card for its ability', async () => {
    expect((await inContext(() => mayOpen(onePerformance, { ability: 'seats.orders.sell' }), onePerformance)).allowed).toBe(true)
  })
  it('allows nothing with no record when the check is for an action', async () => {
    expect((await inContext(() => can(onePerformance, 'seats.orders.sell'), onePerformance)).allowed).toBe(false)
  })
  it('stays on its record for an action on another record', async () => {
    expect((await inContext(() => can(onePerformance, 'seats.orders.sell', ['seats.performance', newId('prf')], { anyRecord: true }), onePerformance)).allowed).toBe(false)
  })
  it('brings no ability it does not cover', async () => {
    expect((await inContext(() => mayOpen(onePerformance, { ability: 'seats.settings.manage' }), onePerformance)).allowed).toBe(false)
  })
})

describe('a fact held on one record', () => {
  it('counts on any record when asked to show the way, and for no action', async () => {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'seats.performer': ['seats.orders.sell'] }) })
    const actor = person([])
    performers.set(performance.id, new Set([actor.accountId!]))
    try {
      expect(await inContext(() => mayOpen(actor, { ability: 'seats.orders.sell' }), actor)).toEqual({ allowed: true, by: 'fact:seats.performer' })
      expect((await inContext(() => can(actor, 'seats.orders.sell'), actor)).allowed).toBe(false)
    }
    finally {
      performers.delete(performance.id)
    }
  })
})
