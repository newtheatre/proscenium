// Selling on shift (0009): with bar.sale.sell mapped to Front of house's on-shift fact, a steward on
// shift sells at an outlet in the venue of the performance they work, and at no other.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { can, setAccessProvider } from '#kit/access'
import { newId, setClock } from '#kit'
import { env, inContext, keptOff, person, setModule, testAccess } from '../../../../tests/integration/helpers'
import { duty, performance, ready, req as foh, shift, shiftRow, type Made } from '../../../front-of-house/tests/integration/stage'

const steward = person(['front-of-house.shift.sign-up'])
let here: Made
let opensAt: number
const outlet: Record<'here' | 'elsewhere' | 'nowhere', string> = { here: '', elsewhere: '', nowhere: '' }

async function addOutlet(name: string, spaceId: string | null): Promise<string> {
  const list = newId('bpls')
  const id = newId('bout')
  await env.DB.batch([
    env.DB.prepare('INSERT INTO bar_price_lists (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)').bind(list, `${name} prices`),
    env.DB.prepare('INSERT INTO bar_outlets (id, name, kind, price_list_id, space_id, created_at, updated_at) VALUES (?, ?, \'bar\', ?, ?, 0, 0)').bind(id, name, list, spaceId),
  ])
  return id
}

const sells = (id: string) => inContext(async () => (await can(steward, 'bar.sale.sell', ['bar.outlet', id])).allowed)

beforeAll(async () => {
  if (keptOff('front-of-house')) return
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await ready()
  here = await performance()
  const elsewhere = await performance()
  outlet.here = await addOutlet('Foyer bar', here.spaceId)
  outlet.elsewhere = await addOutlet('Studio bar', elsewhere.spaceId)
  outlet.nowhere = await addOutlet('Pop-up bar', null)
  const id = await shift(here.id, await duty('Bar'))
  expect((await foh('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, steward)).body).toMatchObject({ state: 'confirmed' })
  opensAt = Number((await shiftRow(id)).window_opens_at)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'front-of-house.on-shift': ['bar.sale.sell'] }) })
})

afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('selling at an outlet on shift', () => {
  it.skipIf(keptOff('front-of-house'))('sells in the venue of the performance being worked, only while the shift is on', async () => {
    setClock(opensAt - 1)
    expect(await sells(outlet.here)).toBe(false)
    setClock(opensAt)
    expect(await sells(outlet.here)).toBe(true)
    expect(await sells(outlet.elsewhere)).toBe(false)
    // An outlet in no space is worked at no performance.
    expect(await sells(outlet.nowhere)).toBe(false)
  })
})
