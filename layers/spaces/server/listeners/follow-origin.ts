// B4: an inventory item withdrawn takes its bookable with it. Out of service or missing pauses it,
// disposed archives it; either way bookings ahead are cancelled and requests declined, each booker told.
import { defineListener, first, nowMs } from '#kit'
import { displace } from '../displace'
import { bookableOfOrigin } from '../origins'
import { bookableRow, setBookableState } from '../setup'

export default defineListener(async (event, unit) => {
  const found = await bookableOfOrigin('inventory.item', event.payload.itemId as string)
  if (!found) return
  const d = { reason: 'origin-removed' as const, bookableId: found.id }
  const { more } = await displace(unit, d)
  if (more) unit.enqueue('spaces.clear-window', d)
  // A booking under way is never cut short, so the bookable is paused until it ends.
  const underway = await first('SELECT 1 FROM spaces_bookings WHERE bookable_id = ? AND state = \'confirmed\' AND starts_at <= ? AND ends_at > ?', found.id, nowMs(), nowMs())
  const to = event.payload.reason === 'disposed' && !more && !underway ? 'archived' : 'paused'
  if (found.state === to) return
  setBookableState(unit, await bookableRow(found.id), to)
})
