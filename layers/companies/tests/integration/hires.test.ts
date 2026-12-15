// CO-14 and rule E3 (part 8, hire-confirm-needs-booking): a hire's room bookings are linked from Spaces;
// with Spaces on, confirming needs a confirmed one, and with it off calls in a space suffice. The daily
// task waits for linked bookings to end (E4). Spaces shows the hire on the booking, and warns before a
// confirmed hire's booking is moved aside.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setClock, usePoint } from '#kit'
import type { Actor } from '#kit'
import type { ChangeImpact } from '#modules/core'
import { call, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { at, bookable, coreReq, NOV_24, place, purpose, ready } from '../../../spaces/tests/integration/stage'
import spacesBookingGet from '../../../spaces/server/api/spaces/bookings/[id]/index.get'
import companiesPost from '../../server/api/companies/index.post'
import engagementsPost from '../../server/api/companies/[id]/engagements.post'
import movePost from '../../server/api/companies/engagements/[id]/[move].post'
import bookingsGet from '../../server/api/companies/engagements/[id]/bookings.get'
import bookingsPost from '../../server/api/companies/engagements/[id]/bookings.post'
import bookingDelete from '../../server/api/companies/engagements/[id]/bookings/[booking].delete'
import linkableGet from '../../server/api/companies/engagements/[id]/bookings/linkable.get'
import completeEngagements from '../../server/tasks/complete-engagements'

const app = server({
  'POST /api/companies': companiesPost,
  'POST /api/companies/:id/engagements': engagementsPost,
  'POST /api/companies/engagements/:id/:move': movePost,
  'GET /api/companies/engagements/:id/bookings': bookingsGet,
  'POST /api/companies/engagements/:id/bookings': bookingsPost,
  'DELETE /api/companies/engagements/:id/bookings/:booking': bookingDelete,
  'GET /api/companies/engagements/:id/bookings/linkable': linkableGet,
  'GET /api/spaces/bookings/:id': spacesBookingGet,
})
const manager = person(['companies.company.manage', 'companies.engagement.manage', 'spaces.booking.manage'], { name: 'Robin Rooms' })
const outsider = person(['companies.engagement.manage'], { name: 'Olly Other' })
const roomsOnly = person(['spaces.booking.manage'], { name: 'Rhea Rooms' })

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

let n = 0
let room: { bookableId: string, purposeId: string, venueId: string, spaceId: string }
beforeAll(async () => {
  await ready()
  await setModule('companies', true)
  const { venueId, spaceId } = await place()
  room = { bookableId: (await bookable({ spaceId })).id, purposeId: await purpose(), venueId, spaceId }
})
afterAll(async () => {
  setClock(NOV_24)
  await setModule('spaces', true)
})

/** An agreed hire of its own company. */
async function hire() {
  const companyId = (await req(manager, 'POST', '/api/companies', { name: `Hirer ${++n}` })).body.companyId
  const id = (await req(manager, 'POST', `/api/companies/${companyId}/engagements`, { kind: 'hire', title: `Party ${n}` })).body.engagementId as string
  await rows('UPDATE companies_engagements SET state = \'agreed\' WHERE id = ?', id)
  return id
}
async function booking(state: string, from = at(18), to = at(23)) {
  const id = newId('bkg')
  await rows(`INSERT INTO spaces_bookings (id, bookable_id, purpose_id, tier, starts_at, ends_at, state, booked_for, requested_by, title, created_at, updated_at)
    VALUES (?, ?, ?, 5, ?, ?, ?, ?, ?, ?, 0, 0)`, id, room.bookableId, room.purposeId, from, to, state, manager.accountId, manager.accountId, `Booking ${++n}`)
  return id
}
const link = (actor: Actor, engagementId: string, bookingId: string) => req(actor, 'POST', `/api/companies/engagements/${engagementId}/bookings`, { bookingId })
const confirm = (id: string) => req(manager, 'POST', `/api/companies/engagements/${id}/confirm`, {})
const state = async (id: string) => (await rows<{ state: string }>('SELECT state FROM companies_engagements WHERE id = ?', id))[0]!.state

describe('a hire\'s booking in Spaces (CO-14)', () => {
  it.skipIf(keptOff('spaces'))('names the hire on the booking to those who may see it, and warns once the hire is confirmed', async () => {
    const id = await hire()
    const bookingId = await booking('confirmed')
    expect((await link(manager, id, bookingId)).status).toBe(200)
    const seen = async (who: Actor) => (await req(who, 'GET', `/api/spaces/bookings/${bookingId}`)).body.booking.links
    const title = (await rows<{ title: string }>('SELECT title FROM companies_engagements WHERE id = ?', id))[0]!.title
    const company = (await rows<{ name: string }>('SELECT c.name FROM companies_companies c JOIN companies_engagements e ON e.company_id = c.id WHERE e.id = ?', id))[0]!.name
    expect(await seen(manager)).toEqual([{ bookingId, what: `${company}'s hire (${title})`, to: `/console/companies/engagements/${id}`, agreed: false }])
    expect(await seen(roomsOnly)).toEqual([{ bookingId, what: 'a hire', to: null, agreed: false }])

    expect((await confirm(id)).status).toBe(200)
    expect(await seen(manager)).toMatchObject([{ agreed: true }])

    const production = await coreReq('POST', '/api/core/productions', { title: 'In the way', kind: 'own' })
    const show = await coreReq('POST', `/api/core/productions/${production.body.id}/performances`, { venueId: room.venueId, spaceId: room.spaceId, startsAt: at(19) })
    expect(show.status, JSON.stringify(show.body)).toBe(200)
    const impact = (change: Parameters<ChangeImpact['impact']>[0]) => inContext(async () => {
      const out: string[] = []
      for (const { value } of await usePoint<ChangeImpact>('core.change-impact')) out.push(...await value.impact(change, manager))
      return out
    })
    const warning = `A booking for ${company}'s hire (${title}) is already confirmed: tell them before you go ahead.`
    expect(await impact({ record: { type: 'core.performance', id: show.body.id }, kind: 'reschedule', to: { startsAt: at(19), endsAt: at(21) } })).toContain(warning)
    expect(await impact({ record: { type: 'core.space', id: room.spaceId }, kind: 'space.managed', to: { managed: false } })).toContain(warning)
  })
})

describe('hire bookings (CO-14, E3)', () => {
  it.skipIf(keptOff('spaces'))('needs a confirmed linked booking to confirm while Spaces is on', async () => {
    const id = await hire()
    expect((await confirm(id)).body.code).toBe('companies.engagement.needs-booking')
    const requested = await booking('requested')
    const found = await req(manager, 'GET', `/api/companies/engagements/${id}/bookings/linkable?q=Booking`)
    expect(found.body.bookings.map((b: any) => b.bookingId)).toContain(requested)
    expect((await link(manager, id, requested)).status).toBe(200)
    expect((await confirm(id)).body.code).toBe('companies.engagement.needs-booking')

    await rows('UPDATE spaces_bookings SET state = \'confirmed\' WHERE id = ?', requested)
    const listed = await req(manager, 'GET', `/api/companies/engagements/${id}/bookings`)
    expect(listed.body).toMatchObject({ inUse: true, canManage: true, bookings: [{ bookingId: requested, state: 'confirmed', startsAt: at(18), endsAt: at(23) }] })
    expect((await confirm(id)).status).toBe(200)
    expect(await state(id)).toBe('confirmed')
  })

  it.skipIf(keptOff('spaces'))('refuses a booking linked elsewhere, one not the person\'s to manage, one called off, and a visiting engagement', async () => {
    const [first, second] = [await hire(), await hire()]
    const taken = await booking('confirmed')
    expect((await link(manager, first, taken)).status).toBe(200)
    expect((await link(manager, second, taken)).body.code).toBe('companies.hire.linked')
    expect((await link(outsider, second, await booking('confirmed'))).body.code).toBe('companies.hire.booking')
    expect((await link(manager, second, await booking('cancelled'))).body.code).toBe('companies.hire.booking')
    await rows('UPDATE companies_engagements SET kind = \'visiting\' WHERE id = ?', second)
    expect((await link(manager, second, await booking('confirmed'))).body.code).toBe('companies.hire.not-hire')

    const out = await req(manager, 'DELETE', `/api/companies/engagements/${first}/bookings/${taken}`, {})
    expect(out.status, JSON.stringify(out.body)).toBe(200)
    expect(await rows('SELECT id FROM companies_hire_bookings WHERE booking_id = ?', taken)).toEqual([])
    expect(await rows('SELECT state FROM spaces_bookings WHERE id = ?', taken)).toEqual([{ state: 'confirmed' }])
  })

  it('confirms on calls in a space alone while Spaces is off', async () => {
    const id = await hire()
    await setModule('spaces', false)
    try {
      expect((await confirm(id)).body.code).toBe('companies.engagement.not-ready')
      await rows('INSERT INTO companies_calls (id, engagement_id, kind, space_id, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, \'get-in\', ?, ?, ?, 0, 0)', newId('cpca'), id, 'space-somewhere', at(16), at(18))
      expect((await confirm(id)).status).toBe(200)
      expect((await req(manager, 'GET', `/api/companies/engagements/${id}/bookings`)).body).toMatchObject({ inUse: false, bookings: [] })
    }
    finally {
      await setModule('spaces', true)
    }
  })

  it.skipIf(keptOff('spaces'))('completes a confirmed hire only once its linked bookings have ended (E4)', async () => {
    const id = await hire()
    const evening = await booking('confirmed', at(18), at(23))
    expect((await link(manager, id, evening)).status).toBe(200)
    expect((await confirm(id)).status).toBe(200)
    const run = () => inContext(async () => {
      const unit = createUnit()
      await completeEngagements(unit.view() as never, { dueAt: Date.now() } as never)
      await unit.commit()
    }, { kind: 'job' } as never)
    setClock(at(20))
    await run()
    expect(await state(id)).toBe('confirmed')
    setClock(at(24))
    await run()
    expect(await state(id)).not.toBe('confirmed')
  })
})
