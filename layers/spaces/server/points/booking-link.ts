// Contract for spaces.booking-link: a module that holds a room booking for a record of its own, such
// as Companies' hires. Spaces shows the line on the booking and warns before an agreed one changes.
import type { Actor } from '#kit'
import type { BookingLink } from '../../shared/booking-link'

export type { BookingLink }

export interface BookingLinks {
  links: (bookingIds: string[], actor: Actor) => Promise<BookingLink[]>
}
