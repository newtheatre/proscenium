// Naming and withdrawing guests (spec part 3, rules L2 to L4): a guest is an account made from a name and
// email, given complimentary tickets through the guest issuer. The allocation's count is the guarded
// statement, so two contacts naming its last place at once leave one named and one told it has gone (CO-04).
import { z } from 'zod'
import { first, newId, nowMs, refuse, runInContext, useContext, usePoint } from '#kit'
import type { Actor, UnitOfWork, UnitView } from '#kit'
import { findOrCreateAccount } from '#modules/core'
import { LIMITS } from '../shared/companies'
import type { GuestIssuer } from './points/guest-issuer'

export interface Allocation { id: string, engagementId: string, performanceId: string, places: number, named: number, state: string, namesDueAt: number, holdRef: string | null }

export const guestInput = z.object({
  name: z.string().trim().min(1).max(LIMITS.personName),
  email: z.email().max(LIMITS.email),
  places: z.number().int().min(1).max(LIMITS.places).default(1),
})

export async function requireAllocation(id: string): Promise<Allocation> {
  const allocation = await first<Allocation>(`SELECT id, engagement_id AS engagementId, performance_id AS performanceId, places, named, state,
    names_due_at AS namesDueAt, hold_ref AS holdRef FROM companies_allocations WHERE id = ?`, id)
  if (!allocation) refuse('core.not-found', 'There are no such guest places.', { status: 404 })
  return allocation
}

/** The issuer, run as its own module, so what it signs (a door code) is its own to sign; null while none is on. */
export async function guestIssuer(): Promise<GuestIssuer | null> {
  const [found] = await usePoint<GuestIssuer>('companies.guest-issuer')
  if (!found) return null
  const as = <T>(run: () => Promise<T>) => runInContext({ ...useContext(), module: found.module }, run)
  return {
    issue: (unit, request) => as(() => found.value.issue(unit, request)),
    withdraw: (unit, request) => as(() => found.value.withdraw(unit, request)),
    hold: (unit, request) => as(() => found.value.hold(unit, request)),
    resize: (unit, request) => as(() => found.value.resize(unit, request)),
    release: (unit, request) => as(() => found.value.release(unit, request)),
  }
}

async function issuer(): Promise<GuestIssuer> {
  return await guestIssuer() ?? refuse('companies.guests.no-issuer', 'Guest tickets need the box office, which is switched off.', { status: 409, remedy: 'Ask an administrator to switch on the box office.' })
}

/** L5: puts the holds of these allocations back on sale; the allocations' own state is the caller's. */
export async function releaseHolds(unit: UnitView, holdRefs: (string | null)[]): Promise<void> {
  const refs = holdRefs.filter((r): r is string => !!r)
  const found = refs.length ? await guestIssuer() : null
  for (const holdRef of refs) await found?.release(unit, { holdRef })
}

export async function nameGuest(unit: UnitOfWork, actor: Actor, allocation: Allocation, input: z.infer<typeof guestInput>): Promise<{ guestId: string, orderRef: string }> {
  const at = nowMs()
  if (allocation.state !== 'open' || allocation.namesDueAt <= at)
    refuse('companies.allocation.closed', 'Guest names for this performance are closed.', { status: 409, remedy: 'Ask the box office to issue any more on the night.' })
  if (allocation.named + input.places > allocation.places)
    refuse('companies.allocation.full', 'There are not that many guest places left for this performance.', { status: 409, remedy: 'Name fewer guests, or ask the theatre for more places.' })
  unit.add({
    sql: `UPDATE companies_allocations SET named = named + ?, updated_at = ?
          WHERE id = ? AND state = 'open' AND names_due_at > ? AND named + ? <= places`,
    params: [input.places, at, allocation.id, at, input.places],
  }).expect(1, { code: 'companies.allocation.full', reason: 'Someone has just named a guest for the last place.', remedy: 'Reload to see how many places are left.' })
  const { accountId } = await findOrCreateAccount(unit, { address: input.email, name: input.name, origin: 'named-by-other' })
  const { orderRef } = await (await issuer()).issue(unit, { performanceId: allocation.performanceId, accountId, places: input.places, holdRef: allocation.holdRef })
  const guestId = newId('cpgu')
  unit.add({
    sql: 'INSERT INTO companies_guests (id, allocation_id, account_id, places, order_ref, state, named_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, \'issued\', ?, ?, ?)',
    params: [guestId, allocation.id, accountId, input.places, orderRef, actor.accountId ?? null, at, at],
  })
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, detail, actor_id, at, created_at) VALUES (?, ?, \'guest-named\', ?, ?, ?, ?)',
    params: [newId('cpev'), allocation.engagementId, JSON.stringify({ allocationId: allocation.id, guestId, places: input.places }), actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: ['companies.engagement', allocation.engagementId], detail: { allocationId: allocation.id, guestId, places: input.places } })
  return { guestId, orderRef }
}

export interface Guest { id: string, allocationId: string, engagementId: string, places: number, orderRef: string | null, state: string, namesDueAt: number, allocationState: string, holdRef: string | null }

export async function requireGuest(id: string): Promise<Guest> {
  const guest = await first<Guest>(`SELECT g.id, g.allocation_id AS allocationId, a.engagement_id AS engagementId, g.places, g.order_ref AS orderRef, g.state,
    a.names_due_at AS namesDueAt, a.state AS allocationState, a.hold_ref AS holdRef FROM companies_guests g JOIN companies_allocations a ON a.id = g.allocation_id WHERE g.id = ?`, id)
  if (!guest) refuse('core.not-found', 'There is no such guest.', { status: 404 })
  return guest
}

/** Rule L4: a contact withdraws a guest before the deadline, the box office at any time; the places go back to be named again. */
export async function withdrawGuest(unit: UnitOfWork, actor: Actor, guest: Guest, options: { staff: boolean }): Promise<void> {
  const at = nowMs()
  if (!options.staff && (guest.allocationState !== 'open' || guest.namesDueAt <= at))
    refuse('companies.allocation.closed', 'Guest names for this performance are closed.', { status: 409, remedy: 'Ask the box office to change the guest list.' })
  unit.add({ sql: 'UPDATE companies_guests SET state = \'withdrawn\', updated_at = ? WHERE id = ? AND state <> \'withdrawn\'', params: [at, guest.id] })
    .expect(1, { code: 'companies.guest.withdrawn', reason: 'This guest has already been withdrawn.', remedy: 'Reload the page.' })
  unit.add({ sql: 'UPDATE companies_allocations SET named = named - ?, updated_at = ? WHERE id = ? AND named >= ?', params: [guest.places, at, guest.allocationId, guest.places] })
    .expect(1, { code: 'companies.guest.withdrawn', reason: 'This guest has already been withdrawn.', remedy: 'Reload the page.' })
  // A place withdrawn while the allocation still holds goes back to its hold, to be named again (L4).
  if (guest.orderRef) await (await issuer()).withdraw(unit, { orderRef: guest.orderRef, by: actor.accountId ?? null, holdRef: guest.allocationState === 'released' ? null : guest.holdRef })
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, detail, actor_id, at, created_at) VALUES (?, ?, \'guest-withdrawn\', ?, ?, ?, ?)',
    params: [newId('cpev'), guest.engagementId, JSON.stringify({ allocationId: guest.allocationId, guestId: guest.id, places: guest.places }), actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'update', record: ['companies.engagement', guest.engagementId], detail: { guestId: guest.id, to: 'withdrawn' } })
}
