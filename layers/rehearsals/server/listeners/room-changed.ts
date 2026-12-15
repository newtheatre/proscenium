// B4: a room booking moved; only those whose origin is a rehearsal call are followed.
import { defineListener, first } from '#kit'
import { followRoom } from '../room-state'

export default defineListener(async (event, unit) => {
  const booking = await first<{ origin_type: string | null, origin_id: string | null }>('SELECT origin_type, origin_id FROM spaces_bookings WHERE id = ?', event.payload.bookingId as string)
  if (booking?.origin_type !== 'rehearsals.call' || !booking.origin_id) return
  await followRoom(unit, booking.origin_id)
})
