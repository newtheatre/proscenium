// An outlet's page in Admin (6 December 2026): its history links lead to it, and it lists the outlet's
// latest openings, the one trading first, for someone who may read bar sales as an opening's page asks.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setClock } from '#kit'
import { call, inContext, person, server, setModule } from '../../../../tests/integration/helpers'
import outletOpeningsGet from '../../server/api/bar/outlets/[id]/openings.get'
import { addOutlet } from '../../server/catalogue'
import outletRecord from '../../server/contributions/core.record-resolver/outlet'

const HOUR = 3_600_000 // not-policy: a test's hour
const NOW = Date.UTC(2026, 11, 6, 20) // not-policy: a test's moment
const handle = server({ 'GET /api/bar/outlets/:id/openings': outletOpeningsGet })
const reader = person(['bar.sale.view'])
const setter = person(['bar.outlet.manage'])
const ids = { foyer: '', kiosk: '', trading: '', lastNight: '', older: '', elsewhere: '' }

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => T): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = fn(unit)
    await unit.commit()
    return out
  })
}
async function opening(outletId: string, day: string, openedAt: number, closed: boolean) {
  const id = newId('bopn')
  await env.DB.prepare(`INSERT INTO bar_openings (id, outlet_id, operating_day, state, opened_by, closed_by, opened_at, closed_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, outletId, day, closed ? 'closed' : 'open', reader.accountId, closed ? reader.accountId : null, openedAt, closed ? openedAt + HOUR : null, openedAt, openedAt).run()
  return id
}
async function ask(outletId: string, actor = reader) {
  const response = await call(handle, 'GET', `/api/bar/outlets/${outletId}/openings`, { actor })
  return { status: response.status, body: await response.json() as any }
}

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  ids.foyer = await commit(unit => addOutlet(unit.view(), { name: 'Openings foyer', kind: 'bar' }))
  ids.kiosk = await commit(unit => addOutlet(unit.view(), { name: 'Openings kiosk', kind: 'kiosk' }))
  ids.older = await opening(ids.foyer, '2026-12-04', NOW - 50 * HOUR, true)
  ids.lastNight = await opening(ids.foyer, '2026-12-05', NOW - 26 * HOUR, true)
  ids.trading = await opening(ids.foyer, '2026-12-06', NOW - 2 * HOUR, false)
  ids.elsewhere = await opening(ids.kiosk, '2026-12-06', NOW - HOUR, false)
})

describe("an outlet's page", () => {
  it('is where an outlet named in a history leads', async () => {
    expect(await inContext(() => outletRecord.resolve(ids.foyer))).toEqual({ title: 'Openings foyer', to: `/admin/modules/bar/outlets/${ids.foyer}` })
  })
})

describe("an outlet's openings", () => {
  it('lists only that outlet, the one trading first and then the newest', async () => {
    const { status, body } = await ask(ids.foyer)
    expect(status).toBe(200)
    expect(body.openings.map((o: { id: string }) => o.id)).toEqual([ids.trading, ids.lastNight, ids.older])
    expect(body.openings[0]).toMatchObject({ outletId: ids.foyer, state: 'open', operatingDay: '2026-12-06', paidMinor: 0, sales: 0 })
  })

  it('answers an outlet that has never traded with none', async () => {
    const quiet = await commit(unit => addOutlet(unit.view(), { name: 'Openings quiet', kind: 'bar' }))
    expect((await ask(quiet)).body).toEqual({ openings: [] })
  })

  it('is for someone who may read bar sales, not only set outlets up', async () => {
    expect((await ask(ids.foyer, setter)).status).toBe(403)
  })
})
