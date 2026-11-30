// BO-75: a company's guests get complimentary tickets like any comp, reported as complimentary (L6), from
// the places held for the company (L1) where there are any, else from the band with most room; cancelled
// the same way when the company withdraws one (L4), their places going back to the hold while it lasts.
import { first, refuse } from '#kit'
import type { UnitView } from '#kit'
import { cancelLines } from '../../cancel'
import { claimSeats } from '../../capacity'
import { issueCompOrder } from '../../comps'
import { heldFor, holdGuestPlaces, releaseHeld, resizeHeld } from '../../guest-holds'
import { poolsOf } from '../../setup'

interface Hold { holdRef?: string | null }

/** The band to issue from: the hold's, giving back as many of its places as the guest takes, else the one with most room. */
async function bandFor(unit: UnitView, request: { performanceId: string, places: number } & Hold): Promise<string> {
  const held = request.holdRef ? await heldFor(request.holdRef) : null
  if (held) {
    releaseHeld(unit, held.holdId, Math.min(held.held, request.places))
    return held.bandId
  }
  const band = [...await poolsOf(request.performanceId)].sort((a, b) => (b.capacity - b.claimed) - (a.capacity - a.claimed))[0]
  if (!band) refuse('box-office.comp.bad-band', 'This performance has nothing on sale to issue guest tickets from.', { status: 409, remedy: 'Set up its tickets first.' })
  return band.bandId
}

export default {
  async issue(unit: UnitView, request: { performanceId: string, accountId: string, places: number } & Hold): Promise<{ orderRef: string }> {
    const bandId = await bandFor(unit, request)
    const confirmed = await issueCompOrder(unit, { performanceId: request.performanceId, bandId, quantity: request.places, accountId: request.accountId })
    return { orderRef: confirmed.orderId }
  },

  /** L4: the company withdraws its guest, as a buyer would cancel, so no reason is asked and nothing is refunded. */
  async withdraw(unit: UnitView, request: { orderRef: string, by: string | null } & Hold): Promise<void> {
    const order = await first<{ state: string, places: number }>(`SELECT o.state, count(l.id) AS places
      FROM box_office_orders o JOIN box_office_order_lines l ON l.order_id = o.id AND l.kind = 'ticket' AND l.state = 'live' WHERE o.id = ? GROUP BY o.id`, request.orderRef)
    if (order?.state !== 'confirmed') return
    await cancelLines(unit, request.orderRef, { refund: 'none', kind: 'customer', by: request.by })
    // The seats the cancellation frees in this batch are the ones the hold takes back.
    const held = request.holdRef ? await heldFor(request.holdRef) : null
    if (held) await claimSeats(unit, { holdId: held.holdId, requests: [{ poolId: held.poolId, quantity: order.places }], expiresAt: null })
  },

  hold: (unit: UnitView, request: { performanceId: string, places: number, label: string }) => holdGuestPlaces(unit, request),
  resize: (unit: UnitView, request: { holdRef: string, performanceId: string, places: number }) => resizeHeld(unit, request),
  async release(unit: UnitView, request: { holdRef: string }): Promise<void> {
    releaseHeld(unit, request.holdRef)
  },
}
