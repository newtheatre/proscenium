// What other modules hold room bookings for (spaces.booking-link): read on the booking's page, and
// before a change that would move bookings aside, so nobody unsettles an agreed hire unawares.
import { usePoint, type Actor } from '#kit'
import type { BookingLink, BookingLinks } from './points/booking-link'

export async function bookingLinks(ids: string[], actor: Actor): Promise<BookingLink[]> {
  if (!ids.length) return []
  const sources = await usePoint<BookingLinks>('spaces.booking-link')
  return (await Promise.all(sources.map(s => s.value.links(ids, actor)))).flat()
}
