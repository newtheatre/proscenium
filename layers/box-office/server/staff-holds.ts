// Staff holds (BO-36; Box office specification, part 6, "Staff holds"): places a box-office manager
// takes off sale in one part of the house, with a label and an optional end date, then gives back or
// sells. Places come back to sale in the same batch that sells them, so nobody online can take them
// first. A company's guest places (guest-holds.ts) are staff holds too, and are listed here.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, requireAbility, useContext, type UnitView } from '#kit'
import { accountLabels } from '#modules/core'
import { claimSeats } from './capacity'
import { releaseHeld } from './guest-holds'
import { poolsOf } from './setup'

const LABEL = 80 // not-policy: box_office_holds.label's longest

export interface StaffHold { id: string, label: string | null, bandId: string, band: string, held: number, endsAt: number | null, heldBy: string | null, createdAt: number }
export interface HoldBand { bandId: string, name: string, free: number }

const NOT_FOUND = { code: 'box-office.hold.not-found', reason: 'There is no such hold for this performance.', remedy: 'Look at the performance\'s holds again.' }

interface HoldRow { id: string, label: string | null, band_id: string, band: string, performance_id: string, held: number, ends_at: number | null, held_by: string | null, created_at: number }

const HOLDS = `SELECT h.id, h.label, h.held_by, h.created_at, o.band_id, b.name AS band, o.performance_id,
    count(c.id) AS held, max(c.expires_at) AS ends_at
  FROM box_office_holds h JOIN box_office_claims c ON c.hold_id = h.id AND c.state = 'held' AND c.displaced_for_id IS NULL
    AND (c.expires_at IS NULL OR c.expires_at > ?1)
  JOIN box_office_pools o ON o.id = c.pool_id JOIN box_office_bands b ON b.id = o.band_id
  WHERE h.kind = 'staff'`

/** The places still held for one performance, newest first; a hold with none left, or past its end, is not shown. */
export async function staffHolds(performanceId: string, at = nowMs()): Promise<StaffHold[]> {
  const rows = await all<HoldRow>(`${HOLDS} AND o.performance_id = ?2 GROUP BY h.id ORDER BY h.created_at DESC, h.id`, at, performanceId)
  const names = await accountLabels(rows.flatMap(r => (r.held_by ? [r.held_by] : [])))
  return rows.map(r => ({ id: r.id, label: r.label, bandId: r.band_id, band: r.band, held: r.held, endsAt: r.ends_at, heldBy: r.held_by ? names[r.held_by] ?? null : null, createdAt: r.created_at }))
}

/** One hold as the till shows it, or null when it has nothing left to sell. */
export async function staffHold(holdId: string, at = nowMs()): Promise<StaffHold & { performanceId: string } | null> {
  const row = await first<HoldRow>(`${HOLDS} AND h.id = ?2 GROUP BY h.id`, at, holdId)
  return row ? { id: row.id, label: row.label, bandId: row.band_id, band: row.band, held: row.held, endsAt: row.ends_at, heldBy: null, createdAt: row.created_at, performanceId: row.performance_id } : null
}

/** The seating parts of the house a hold can be placed in, with how many are free now. */
export async function holdBands(performanceId: string): Promise<HoldBand[]> {
  return (await poolsOf(performanceId)).filter(p => p.bandKind !== 'wheelchair').map(p => ({ bandId: p.bandId, name: p.bandName, free: Math.max(0, p.capacity - p.claimed) }))
}

export interface HoldRequest { performanceId: string, bandId: string, places: number, label: string, endsAt: number | null }

/** Takes `places` off sale in one part of the house, all or none, until `endsAt` or until given back. */
export async function holdSeats(unit: UnitView, request: HoldRequest): Promise<{ holdId: string }> {
  const at = nowMs()
  const pool = (await poolsOf(request.performanceId)).find(p => p.bandId === request.bandId && p.bandKind !== 'wheelchair')
  if (!pool) refuse('box-office.hold.no-band', 'That part of the house is not on sale for this performance.', { status: 422, remedy: 'Choose another part of the house.', fields: { bandId: 'invalid' } })
  if (request.endsAt !== null && request.endsAt <= at) refuse('box-office.hold.ends-past', 'The hold would end before it began.', { status: 422, remedy: 'Choose a time still to come, or no end.', fields: { endsAt: 'invalid' } })
  const holdId = newId('hold')
  const label = request.label.trim().slice(0, LABEL)
  unit.add(sql`INSERT INTO box_office_holds (id, kind, order_id, label, held_by, created_at, updated_at) VALUES (${holdId}, 'staff', NULL, ${label}, ${useContext().actor.accountId ?? null}, ${at}, ${at})`)
  await claimSeats(unit, { holdId, requests: [{ poolId: pool.id, quantity: request.places }], expiresAt: request.endsAt })
  unit.audit({ action: 'create', record: ['core.performance', request.performanceId], detail: { staffHold: holdId, bandId: request.bandId, places: request.places, endsAt: request.endsAt } })
  return { holdId }
}

async function ownHold(performanceId: string, holdId: string): Promise<StaffHold & { performanceId: string }> {
  const hold = await staffHold(holdId)
  if (!hold || hold.performanceId !== performanceId) refuse(NOT_FOUND.code, NOT_FOUND.reason, { status: 404, remedy: NOT_FOUND.remedy })
  return hold
}

/** Renames a hold, or moves or clears its end date. */
export async function changeStaffHold(unit: UnitView, performanceId: string, holdId: string, change: { label?: string, endsAt?: number | null }): Promise<void> {
  const at = nowMs()
  const hold = await ownHold(performanceId, holdId)
  if (change.label !== undefined)
    unit.add(sql`UPDATE box_office_holds SET label = ${change.label.trim().slice(0, LABEL)}, updated_at = ${at} WHERE id = ${holdId} AND kind = 'staff'`).expect(1)
  if (change.endsAt !== undefined) {
    if (change.endsAt !== null && change.endsAt <= at) refuse('box-office.hold.ends-past', 'The hold would end before it began.', { status: 422, remedy: 'Choose a time still to come, or no end.', fields: { endsAt: 'invalid' } })
    unit.add(sql`UPDATE box_office_claims SET expires_at = ${change.endsAt} WHERE hold_id = ${holdId} AND state = 'held' AND displaced_for_id IS NULL`)
  }
  unit.audit({ action: 'update', record: ['core.performance', performanceId], detail: { staffHold: holdId, ...(change.endsAt !== undefined ? { endsAt: change.endsAt, endsAtWas: hold.endsAt } : {}), ...(change.label !== undefined ? { relabelled: true } : {}) } })
}

/** Puts `places` of a hold back on sale, or all of them. */
export async function releaseStaffHold(unit: UnitView, performanceId: string, holdId: string, places?: number): Promise<{ released: number }> {
  const hold = await ownHold(performanceId, holdId)
  const released = Math.min(places ?? hold.held, hold.held)
  releaseHeld(unit, holdId, released)
  unit.audit({ action: 'update', record: ['core.performance', performanceId], detail: { staffHold: holdId, released } })
  return { released }
}

/**
 * Selling at the desk from a hold: as many of its places as the sale has tickets in its part of the
 * house go back on sale, in the batch that then takes them. Needs the right to manage holds.
 */
export async function sellFromHold(unit: UnitView, sale: { performanceId: string, fromHold: string, lines: { bandId: string, quantity: number }[] }): Promise<void> {
  await requireAbility(useContext().actor, 'box-office.hold.manage', ['core.performance', sale.performanceId])
  const hold = await ownHold(sale.performanceId, sale.fromHold)
  const wanted = sale.lines.filter(l => l.bandId === hold.bandId).reduce((sum, l) => sum + l.quantity, 0)
  if (!wanted) refuse('box-office.hold.other-band', `None of these tickets are in ${hold.band}, where the places are held.`, { status: 422, remedy: 'Choose tickets in that part of the house, or stop selling from the hold.' })
  const released = Math.min(wanted, hold.held)
  releaseHeld(unit, hold.id, released)
  unit.audit({ action: 'update', record: ['core.performance', sale.performanceId], detail: { staffHold: hold.id, sold: released } })
}

/** Gives back places whose hold has ended, so the house's counts stay true between sales. */
export function releaseEndedHolds(unit: UnitView, at = nowMs()): void {
  unit.add(sql`UPDATE box_office_claims SET state = 'released', released_at = ${at}, release_reason = 'expired'
    WHERE state = 'held' AND expires_at IS NOT NULL AND expires_at <= ${at} AND displaced_for_id IS NULL
      AND hold_id IN (SELECT id FROM box_office_holds WHERE kind = 'staff')`)
}
