// A request asks each fact once: a menu checks dozens of abilities that share a few facts, and a
// person who holds none of them made every check ask every fact again.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setAccessProvider } from '#kit/access'
import { mayOpen } from '../../layers/core/server/interface/navigation'
import { performers } from '../fixtures/modules/seats/server/facts/performer'
import { inContext, person, testAccess } from './helpers'

afterEach(() => {
  setAccessProvider(testAccess)
  vi.restoreAllMocks()
})

describe('fact checks within one request', () => {
  it('enumerate a fact\'s holders once however many abilities it maps to', async () => {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'seats.performer': ['seats.orders.sell', 'seats.settings.manage'] }) })
    const enumerated = vi.spyOn(performers, 'values')
    const actor = person([])
    await inContext(async () => {
      expect((await mayOpen(actor, { ability: 'seats.orders.sell' })).allowed).toBe(false)
      expect((await mayOpen(actor, { ability: 'seats.settings.manage' })).allowed).toBe(false)
    }, actor)
    expect(enumerated).toHaveBeenCalledTimes(1)
  })

  it('asks again in a new request', async () => {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'seats.performer': ['seats.orders.sell'] }) })
    const enumerated = vi.spyOn(performers, 'values')
    const actor = person([])
    await inContext(() => mayOpen(actor, { ability: 'seats.orders.sell' }), actor)
    await inContext(() => mayOpen(actor, { ability: 'seats.orders.sell' }), actor)
    expect(enumerated).toHaveBeenCalledTimes(2)
  })
})
