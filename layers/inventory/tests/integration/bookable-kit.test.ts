// Bookable kit (INV-40, INV-41; B1 to B4, C5; I-39, I-40): an item made bookable in Spaces is
// described from its own record, a loan and a booking of it never overlap whichever comes first,
// and withdrawing it pauses or archives the bookable and cancels the bookings ahead.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock, type Actor } from '#kit'
import { call, deliver, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import lendRoute from '../../server/api/inventory/loans/index.post'
import dueBackRoute from '../../server/api/inventory/loans/[id]/due-back.post'
import makeBookable from '../../../spaces/server/api/spaces/bookables/index.post'
import offer from '../../../spaces/server/api/spaces/origins/index.get'
import book from '../../../spaces/server/api/spaces/bookings/index.post'
import itemCheck from '../../../spaces/server/contributions/core.record-check/inventory-item'
import { place, purpose } from '../../../spaces/tests/integration/stage'
import { at, attempt, day, item, ready, shelf, type Shelf } from './stage'

const app = server({
  'POST /api/inventory/loans': lendRoute,
  'POST /api/inventory/loans/:id/due-back': dueBackRoute,
  'POST /api/spaces/bookables': makeBookable,
  'GET /api/spaces/origins': offer,
  'POST /api/spaces/bookings': book,
})

const admin = person(['spaces.bookable.manage'])
const lead = person(['inventory.loan.approve'])
const booker = person(['spaces.booking.request'])

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
const detailOf = (r: { body: any }) => r.body?.detail ?? r.body?.data?.detail
const ok = (r: { status: number, body: any }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
const lend = (s: Shelf, itemId: string, from: number, to: number) => req(lead, 'POST', '/api/inventory/loans', {
  departmentId: s.departmentId, kind: 'outside', borrowerName: 'Albany Players', borrowerEmail: 'props@albany.example', purpose: 'Panto',
  startsOn: day(from), dueBackOn: day(to), itemIds: [itemId],
})
const ask = (bookableId: string, purposeId: string, startsAt: number, endsAt: number) => ({ bookableId, purposeId, startsAt, endsAt, title: 'Recording', notes: null, attendees: null })

let venueId = ''
let purposeId = ''

/** An item at a store in a venue, made bookable through Spaces' route and open at all hours. */
async function bookableItem(fields: Parameters<typeof item>[1] = {}) {
  const s = await shelf()
  await rows('UPDATE inventory_locations SET venue_id = ? WHERE id = ?', venueId, s.locationId)
  const itemId = await item(s, fields)
  const { bookableId } = ok(await req(admin, 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: itemId }, approvalNote: null }))
  await rows('UPDATE spaces_bookables SET always_open = 1 WHERE id = ?', bookableId)
  return { s, itemId, bookableId: bookableId as string }
}

beforeAll(async () => {
  await ready()
  await setModule('spaces', true)
  venueId = (await place()).venueId
  purposeId = await purpose()
  // Bookings open only so far ahead, so the tests run from the Monday before.
  setClock(at(-1, 9))
})
afterAll(() => setClock(undefined))

describe('making an item bookable (INV-40, SP-49, B2)', () => {
  it.skipIf(keptOff('spaces'))('takes its name, home venue and requirements from the item, once, and only while it is in use', async () => {
    const s = await shelf()
    await rows('UPDATE inventory_locations SET venue_id = ? WHERE id = ?', venueId, s.locationId)
    await rows('UPDATE inventory_categories SET requirements = \'["training:van"]\' WHERE id = ?', s.categoryId)
    const van = await item(s)
    const [{ tag, name }] = await rows<{ tag: string, name: string }>('SELECT tag, name FROM inventory_items WHERE id = ?', van)
    expect(ok(await req(admin, 'GET', `/api/spaces/origins?type=inventory.item&id=${van}`)).bookable).toBeNull()
    const { bookableId } = ok(await req(admin, 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: van }, approvalNote: null }))
    expect((await rows('SELECT kind, name, home_venue_id, requirements, origin FROM spaces_bookables WHERE id = ?', bookableId))[0])
      .toEqual({ kind: 'resource', name: `${tag} ${name}`, home_venue_id: venueId, requirements: '["training:van"]', origin: `inventory.item:${van}` })
    expect(code(await req(admin, 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: van }, approvalNote: null }))).toBe('spaces.origin.bookable')
    expect(code(await req(admin, 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: await item(s, { state: 'out-of-service' }) }, approvalNote: null }))).toBe('spaces.origin.unusable')
    expect(code(await req(admin, 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: 'kit_none' }, approvalNote: null }))).toBe('spaces.origin.not-found')
    expect((await req(person(['inventory.item.edit']), 'POST', '/api/spaces/bookables', { origin: { type: 'inventory.item', id: van }, approvalNote: null })).status).toBe(403)
  })

  it.skipIf(keptOff('spaces'))('shows on the item\'s page whether it is bookable, with the way there (SP-52)', async () => {
    const s = await shelf()
    const lamp = await item(s)
    const check = (id: string) => inContext(() => itemCheck.check(id), admin)
    expect(await check(lamp)).toMatchObject({ done: false, link: `/admin/modules/spaces/bookables?origin=inventory.item:${lamp}` })
    const { itemId, bookableId } = await bookableItem()
    expect(await check(itemId)).toMatchObject({ done: true, sentence: 'Bookable in Spaces', link: `/admin/modules/spaces/bookables/${bookableId}` })
  })
})

describe('a booking and a loan never overlap (INV-41, C5, I-39)', () => {
  it.skipIf(keptOff('spaces'))('refuses a loan over a confirmed booking, naming it booked', async () => {
    const { s, itemId, bookableId } = await bookableItem()
    ok(await req(booker, 'POST', '/api/spaces/bookings', ask(bookableId, purposeId, at(3, 14), at(3, 16))))
    const clash = await lend(s, itemId, 2, 4)
    expect(code(clash)).toBe('inventory.loan.clash')
    expect(detailOf(clash)).toEqual({ [itemId]: 'booked' })
    ok(await lend(s, itemId, 5, 6))
  })

  it.skipIf(keptOff('spaces'))('refuses a booking over a promised loan, and over a loan moved to cover it', async () => {
    const { s, itemId, bookableId } = await bookableItem()
    const { loanId } = ok(await lend(s, itemId, 10, 12))
    expect(code(await req(booker, 'POST', '/api/spaces/bookings', ask(bookableId, purposeId, at(11, 14), at(11, 16))))).toBe('spaces.clash')
    ok(await req(booker, 'POST', '/api/spaces/bookings', ask(bookableId, purposeId, at(14, 14), at(14, 16))))
    expect(code(await req(lead, 'POST', `/api/inventory/loans/${loanId}/due-back`, { dueBackOn: day(15) }))).toBe('inventory.loan.clash')
  })
})

describe('withdrawn kit leaves the diary (B4, I-40)', () => {
  const withdraw = (itemId: string, reason: string) => attempt(unit => unit.announce('inventory.item.withdrawn', { itemId, reason }, { record: ['inventory.item', itemId] }))
  const bookingsOf = (bookableId: string) => rows<{ state: string, closed_reason: string | null }>('SELECT state, closed_reason FROM spaces_bookings WHERE bookable_id = ?', bookableId)

  it.skipIf(keptOff('spaces'))('out of service pauses the bookable and cancels the bookings ahead', async () => {
    const { itemId, bookableId } = await bookableItem()
    ok(await req(booker, 'POST', '/api/spaces/bookings', ask(bookableId, purposeId, at(20, 14), at(20, 16))))
    expect(await withdraw(itemId, 'out-of-service')).toBe('ok')
    await deliver()
    expect((await rows('SELECT state FROM spaces_bookables WHERE id = ?', bookableId))[0]).toEqual({ state: 'paused' })
    expect(await bookingsOf(bookableId)).toEqual([{ state: 'cancelled', closed_reason: 'origin-removed' }])
  })

  it.skipIf(keptOff('spaces'))('disposed archives it', async () => {
    const { itemId, bookableId } = await bookableItem()
    ok(await req(booker, 'POST', '/api/spaces/bookings', ask(bookableId, purposeId, at(21, 14), at(21, 16))))
    expect(await withdraw(itemId, 'disposed')).toBe('ok')
    await deliver()
    expect((await rows('SELECT state FROM spaces_bookables WHERE id = ?', bookableId))[0]).toEqual({ state: 'archived' })
    expect(await bookingsOf(bookableId)).toEqual([{ state: 'cancelled', closed_reason: 'origin-removed' }])
  })
})
