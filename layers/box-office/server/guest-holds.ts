// A company's unnamed guest places (Companies L1, CO-26): a staff hold of claims with no end, in the band
// with most room, labelled for the company, so they never go on sale and never count as sold. Naming a
// guest moves places from the hold to their complimentary order in the same batch; withdrawing moves them back.
import { first, newId, nowMs, useContext, type UnitView } from '#kit'
import { claimSeats } from './capacity'
import { poolsOf } from './setup'

const LABEL = 80 // not-policy: box_office_holds.label's longest

interface Held { holdId: string, poolId: string, bandId: string, held: number }

export async function heldFor(holdRef: string): Promise<Held | null> {
  return first<Held>(`SELECT h.id AS holdId, o.id AS poolId, o.band_id AS bandId,
      (SELECT count(*) FROM box_office_claims c WHERE c.hold_id = h.id AND c.state = 'held') AS held
    FROM box_office_holds h JOIN box_office_pools o ON o.id = (SELECT c.pool_id FROM box_office_claims c WHERE c.hold_id = h.id LIMIT 1)
    WHERE h.id = ? AND h.kind = 'staff'`, holdRef)
}

/** Takes up to `places` places off sale under a new staff hold; fewer when fewer are free, none when nothing is on sale. */
export async function holdGuestPlaces(unit: UnitView, request: { performanceId: string, places: number, label: string }): Promise<{ holdRef: string }> {
  const at = nowMs()
  const holdId = newId('hold')
  unit.add({
    sql: 'INSERT INTO box_office_holds (id, kind, order_id, label, held_by, created_at, updated_at) VALUES (?, \'staff\', NULL, ?, ?, ?, ?)',
    params: [holdId, request.label.slice(0, LABEL), useContext().actor.accountId ?? null, at, at],
  })
  const band = [...await poolsOf(request.performanceId)].sort((a, b) => (b.capacity - b.claimed) - (a.capacity - a.claimed))[0]
  const quantity = band ? Math.min(request.places, Math.max(0, band.capacity - band.claimed)) : 0
  if (quantity) await claimSeats(unit, { holdId, requests: [{ poolId: band!.id, quantity }], expiresAt: null })
  return { holdRef: holdId }
}

/** Gives back `count` of the hold's places, so a guest's order or general sale can take them. */
export function releaseHeld(unit: UnitView, holdRef: string, count?: number): void {
  unit.add({
    sql: `UPDATE box_office_claims SET state = 'released', released_at = ?1, release_reason = 'staff'
      WHERE id IN (SELECT id FROM box_office_claims WHERE hold_id = ?2 AND state = 'held' ORDER BY id LIMIT ?3)`,
    params: [nowMs(), holdRef, count ?? -1],
  })
}

/** Keeps the hold at `places`: gives back what is over, or takes more of the same band while it is free. */
export async function resizeHeld(unit: UnitView, request: { holdRef: string, places: number, performanceId: string }): Promise<void> {
  const held = await heldFor(request.holdRef)
  const now = held?.held ?? 0
  if (request.places < now) return releaseHeld(unit, request.holdRef, now - request.places)
  const pools = await poolsOf(request.performanceId)
  const pool = pools.find(p => p.id === held?.poolId) ?? [...pools].sort((a, b) => (b.capacity - b.claimed) - (a.capacity - a.claimed))[0]
  const more = pool ? Math.min(request.places - now, Math.max(0, pool.capacity - pool.claimed)) : 0
  if (more) await claimSeats(unit, { holdId: request.holdRef, requests: [{ poolId: pool!.id, quantity: more }], expiresAt: null })
}
