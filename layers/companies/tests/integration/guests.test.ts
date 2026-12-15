// CO-04, CO-27, CO-28 and BO-75 (part 8, last-guest-place-once): two contacts naming the last guest place
// at once leave one guest issued complimentary tickets; withdrawing one cancels them and frees the place.
// CO-26 and CO-29: unnamed places are held in Box office until the deadline, then released or kept.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, type House } from '../../../box-office/tests/integration/stage'
import guestsPost from '../../server/api/companies/allocations/[id]/guests.post'
import guestsGet from '../../server/api/companies/engagements/[id]/guests.get'
import withdrawPost from '../../server/api/companies/guests/[id]/withdraw.post'
import { guestIssuer } from '../../server/guests'
import guestDeadlines from '../../server/tasks/guest-deadlines'

const app = server({
  'POST /api/companies/allocations/:id/guests': guestsPost,
  'GET /api/companies/engagements/:id/guests': guestsGet,
  'POST /api/companies/guests/:id/withdraw': withdrawPost,
})

let h: House

const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
  await unit.commit()
})

async function req<T = any>(actor: Actor, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, body === undefined ? 'GET' : 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function account(): Promise<Actor> {
  const who = person([])
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', 0, 0)', who.accountId, 'Company contact')
  return who
}

/** A company with two live contacts and one allocation of `places` for the house's performance. */
async function allocation(places: number, contacts: Actor[], namesDueAt = Date.UTC(2027, 0, 1)): Promise<{ id: string, engagementId: string }> {
  h = await house(20)
  const companyId = newId('cpy')
  const engagementId = newId('cpe')
  const id = newId('cpg')
  await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Company ${companyId}`)
  for (const contact of contacts) await rows('INSERT INTO companies_contacts (id, company_id, account_id, created_at, updated_at) VALUES (?, ?, ?, 0, 0)', newId('cpc'), companyId, contact.accountId)
  await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', ?, \'Guests\', \'confirmed\', \'GBP\', 0, 0)', engagementId, companyId, h.productionId)
  await rows('INSERT INTO companies_allocations (id, engagement_id, performance_id, places, names_due_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, 0)', id, engagementId, h.performanceId, places, namesDueAt)
  return { id, engagementId }
}

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  await setModule('companies', true)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'companies.contact-of': ['companies.engagement.view-own', 'companies.guest.name'] }) })
})
afterAll(() => setAccessProvider(testAccess))

describe('guest places (CO-04, BO-75)', () => {
  it('gives the last place to one of two contacts naming at once', async () => {
    const [ada, ben] = [await account(), await account()]
    const { id } = await allocation(1, [ada, ben])
    const [first, second] = await Promise.all([
      req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest One', email: 'guest.one@example.org' }),
      req(ben, `/api/companies/allocations/${id}/guests`, { name: 'Guest Two', email: 'guest.two@example.org' }),
    ])
    expect([first.status, second.status].sort()).toEqual([200, 409])
    expect([first, second].find(r => r.status === 409)!.body.code).toBe('companies.allocation.full')
    expect(await rows('SELECT places, named FROM companies_allocations WHERE id = ?', id)).toEqual([{ places: 1, named: 1 }])
    const guests = await rows<{ order_ref: string, state: string }>('SELECT order_ref, state FROM companies_guests WHERE allocation_id = ?', id)
    expect(guests).toEqual([{ order_ref: expect.stringMatching(/^ord_/), state: 'issued' }])
    expect(await rows('SELECT state, total_minor FROM box_office_orders WHERE id = ?', guests[0]!.order_ref)).toEqual([{ state: 'confirmed', total_minor: 0 }])
    expect(await rows('SELECT t.kind FROM box_office_order_lines l JOIN box_office_ticket_types t ON t.id = l.ticket_type_id WHERE l.order_id = ?', guests[0]!.order_ref)).toEqual([{ kind: 'complimentary' }])
  })

  it('refuses someone who is not a contact, and names closed at the deadline', async () => {
    const ada = await account()
    const { id } = await allocation(2, [ada], NOV_16 - 1)
    expect((await req(person([]), `/api/companies/allocations/${id}/guests`, { name: 'Guest', email: 'guest.three@example.org' })).status).toBe(403)
    expect((await req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest', email: 'guest.three@example.org' })).body.code).toBe('companies.allocation.closed')
  })

  it('lets the box office name a guest and a plus-one, within the places', async () => {
    const box = person(['companies.allocation.manage'])
    const { id } = await allocation(2, [])
    expect((await req(box, `/api/companies/allocations/${id}/guests`, { name: 'Guest Four', email: 'guest.four@example.org', places: 3 })).body.code).toBe('companies.allocation.full')
    expect((await req(box, `/api/companies/allocations/${id}/guests`, { name: 'Guest Four', email: 'guest.four@example.org', places: 2 })).status).toBe(200)
    expect(await rows('SELECT count(*) AS n FROM box_office_order_lines WHERE order_id = (SELECT order_ref FROM companies_guests WHERE allocation_id = ?)', id)).toEqual([{ n: 2 }])
  })
})

describe('withdrawing a guest (CO-28, L4)', () => {
  it('cancels their tickets and gives the place back, once', async () => {
    const ada = await account()
    const { id, engagementId } = await allocation(1, [ada])
    const guestId = (await req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest Five', email: 'guest.five@example.org' })).body.guestId
    const seen = (await req(ada, `/api/companies/engagements/${engagementId}/guests`)).body
    expect(seen).toMatchObject({ canName: true, canManage: false, issuer: true, allocations: [{ id, places: 1, named: 1, guests: [{ id: guestId, name: 'Guest Five', places: 1, state: 'issued' }] }] })

    expect((await req(ada, `/api/companies/guests/${guestId}/withdraw`, {})).status).toBe(200)
    expect((await req(ada, `/api/companies/guests/${guestId}/withdraw`, {})).body.code).toBe('companies.guest.withdrawn')
    expect(await rows('SELECT named FROM companies_allocations WHERE id = ?', id)).toEqual([{ named: 0 }])
    const [guest] = await rows<{ order_ref: string, state: string }>('SELECT order_ref, state FROM companies_guests WHERE id = ?', guestId)
    expect(guest!.state).toBe('withdrawn')
    expect(await rows('SELECT state FROM box_office_orders WHERE id = ?', guest!.order_ref)).toEqual([{ state: 'cancelled' }])
    expect((await req(ada, `/api/companies/engagements/${engagementId}/guests`)).body.allocations[0].guests).toEqual([])
    expect((await req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest Six', email: 'guest.six@example.org' })).status).toBe(200)
  })

  it('closes for a contact at the deadline, but not for the box office', async () => {
    const ada = await account()
    const { id } = await allocation(2, [ada], NOV_16 + 60_000)
    const guestId = (await req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest Seven', email: 'guest.seven@example.org' })).body.guestId
    setClock(NOV_16 + 120_000)
    expect((await req(ada, `/api/companies/guests/${guestId}/withdraw`, {})).body.code).toBe('companies.allocation.closed')
    expect((await req(person([]), `/api/companies/guests/${guestId}/withdraw`, {})).status).toBe(403)
    expect((await req(person(['companies.allocation.manage']), `/api/companies/guests/${guestId}/withdraw`, {})).status).toBe(200)
    setClock(NOV_16)
  })
})

const held = (holdRef: string) => rows<{ n: number }>('SELECT count(*) AS n FROM box_office_claims WHERE hold_id = ? AND state = \'held\'', holdRef).then(r => r[0]!.n)
const claimed = () => rows<{ claimed: number }>('SELECT sum(claimed) AS claimed FROM box_office_pools WHERE performance_id = ?', h.performanceId).then(r => r[0]!.claimed)

/** An allocation whose places are held in Box office, as accepting an agreement makes it (CO-26). */
async function withHold(places: number, contacts: Actor[], namesDueAt?: number): Promise<{ id: string, engagementId: string, holdRef: string }> {
  const made = await allocation(places, contacts, namesDueAt)
  const issuer = await inContext(() => guestIssuer())
  const holdRef = await inContext(async () => {
    const unit = createUnit()
    const { holdRef } = await issuer!.hold(unit.view(), { performanceId: h.performanceId, places, label: 'Guests of Held Company' })
    unit.add({ sql: 'UPDATE companies_allocations SET hold_ref = ? WHERE id = ?', params: [holdRef, made.id] })
    await unit.commit()
    return holdRef
  })
  return { ...made, holdRef }
}

const deadlines = () => inContext(async () => {
  const unit = createUnit()
  await guestDeadlines(unit.view(), { dueAt: Date.now() })
  await unit.commit()
})

describe('places held until named (CO-26, L1)', () => {
  it('holds them off sale, moves a named guest\'s places from the hold, and puts a withdrawn one back', async () => {
    const ada = await account()
    const { id, holdRef } = await withHold(2, [ada])
    expect(await held(holdRef)).toBe(2)
    expect(await claimed()).toBe(2)
    expect(await rows('SELECT kind, label, order_id FROM box_office_holds WHERE id = ?', holdRef)).toEqual([{ kind: 'staff', label: 'Guests of Held Company', order_id: null }])

    const guestId = (await req(ada, `/api/companies/allocations/${id}/guests`, { name: 'Guest Held', email: 'guest.held@example.org' })).body.guestId
    expect([await held(holdRef), await claimed()]).toEqual([1, 2])
    expect((await req(ada, `/api/companies/guests/${guestId}/withdraw`, {})).status).toBe(200)
    expect([await held(holdRef), await claimed()]).toEqual([2, 2])
  })
})

describe('the names deadline (CO-29, L1, L5)', () => {
  it('reminds the contacts who receive guest places once, then puts unnamed places back on sale at the deadline', async () => {
    const ada = await account()
    const { id, holdRef } = await withHold(2, [ada], NOV_16 + 3_600_000)
    await rows('UPDATE companies_contacts SET receives = \'["guests"]\' WHERE account_id = ?', ada.accountId)
    await deadlines()
    await deadlines()
    expect(await rows('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'companies.guests-due\' AND account_id = ?', ada.accountId)).toEqual([{ n: 1 }])

    setClock(NOV_16 + 3_600_001)
    await deadlines()
    expect(await rows('SELECT state FROM companies_allocations WHERE id = ?', id)).toEqual([{ state: 'released' }])
    expect([await held(holdRef), await claimed()]).toEqual([0, 0])
    setClock(NOV_16)
  })

  it('keeps unnamed places held for the box office while keep-unnamed is on', async () => {
    const { id, holdRef } = await withHold(2, [], NOV_16 - 1)
    await setting('companies.guests.keep-unnamed', true)
    try {
      await deadlines()
      expect(await rows('SELECT state FROM companies_allocations WHERE id = ?', id)).toEqual([{ state: 'closed' }])
      expect(await held(holdRef)).toBe(2)
    }
    finally {
      await setting('companies.guests.keep-unnamed', false)
    }
  })
})

describe('the names deadline at festival scale (CO-29)', () => {
  it('reminds every contact and then releases every allocation of thirty in one run', async () => {
    const issuer = await inContext(() => guestIssuer())
    const made: { id: string, holdRef: string, contact: Actor }[] = []
    for (let i = 0; i < 30; i++) {
      h = await house(4)
      const contact = await account()
      const [companyId, engagementId, id] = [newId('cpy'), newId('cpe'), newId('cpg')]
      await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, ?, 0, 0)', companyId, `Festival company ${companyId}`)
      await rows('INSERT INTO companies_contacts (id, company_id, account_id, receives, created_at, updated_at) VALUES (?, ?, ?, \'["guests"]\', 0, 0)', newId('cpc'), companyId, contact.accountId)
      await rows('INSERT INTO companies_engagements (id, company_id, kind, production_id, title, state, currency, created_at, updated_at) VALUES (?, ?, \'visiting\', ?, ?, \'confirmed\', \'GBP\', 0, 0)', engagementId, companyId, h.productionId, `Festival show ${i}`)
      await rows('INSERT INTO companies_allocations (id, engagement_id, performance_id, places, names_due_at, created_at, updated_at) VALUES (?, ?, ?, 2, ?, 0, 0)', id, engagementId, h.performanceId, NOV_16 + 3_600_000)
      const holdRef = await inContext(async () => {
        const unit = createUnit()
        const { holdRef } = await issuer!.hold(unit.view(), { performanceId: h.performanceId, places: 2, label: `Guests of festival company ${i}` })
        unit.add({ sql: 'UPDATE companies_allocations SET hold_ref = ? WHERE id = ?', params: [holdRef, id] })
        await unit.commit()
        return holdRef
      })
      made.push({ id, holdRef, contact })
    }
    const ids = JSON.stringify(made.map(m => m.id))
    await deadlines()
    expect(await rows('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'companies.guests-due\' AND account_id IN (SELECT value FROM json_each(?))', JSON.stringify(made.map(m => m.contact.accountId)))).toEqual([{ n: 30 }])

    setClock(NOV_16 + 3_600_001)
    try {
      await deadlines()
      expect(await rows('SELECT state, count(*) AS n FROM companies_allocations WHERE id IN (SELECT value FROM json_each(?)) GROUP BY state', ids)).toEqual([{ state: 'released', n: 30 }])
      expect(await rows('SELECT count(*) AS n FROM box_office_claims WHERE hold_id IN (SELECT value FROM json_each(?)) AND state = \'held\'', JSON.stringify(made.map(m => m.holdRef)))).toEqual([{ n: 0 }])
      expect(await rows('SELECT count(*) AS n FROM core_audit WHERE action = \'state\' AND record_id IN (SELECT engagement_id FROM companies_allocations WHERE id IN (SELECT value FROM json_each(?)))', ids)).toEqual([{ n: 30 }])
    }
    finally {
      setClock(NOV_16)
    }
  })
})
