// Contract for spaces.booking-link: a module that holds a room booking for a record of its own, such
// as Companies' hires. Spaces shows the line on the booking and warns before an agreed one changes.
import type { Actor } from '#kit'

export interface BookingLink {
  bookingId: string
  /** Plain words finishing "This booking is for …", such as "a hire by Acme Players (Spring gala)". */
  what: string
  /** Where this person reads the record it is for; null when they may not. */
  to: string | null
  /** Changing or cancelling the booking unsettles something agreed, such as a confirmed hire. */
  agreed: boolean
}

export interface BookingLinks {
  links: (bookingIds: string[], actor: Actor) => Promise<BookingLink[]>
}
