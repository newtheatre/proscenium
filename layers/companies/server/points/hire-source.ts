// Contract for companies.hire-source (spec part 4, CO-14): the room bookings a hire is for. Spaces
// contributes it; Companies keeps only which hire each booking belongs to. With none, calls stand in (E3).
import type { Actor } from '#kit'

export interface HireBooking {
  bookingId: string
  spaceId: string | null
  /** The room or resource booked, as its owner names it. */
  place: string
  title: string
  startsAt: number
  endsAt: number
  /** Spaces' own state; only `confirmed` counts for confirming a hire. */
  state: string
}

export interface HireSource {
  /** The bookings with these ids; an id that is no booking is left out. Not checked against a person. */
  bookings: (ids: string[]) => Promise<HireBooking[]>
  /** Up to twenty bookings this person may link, still to end and not called off, matching what they typed. */
  linkable: (text: string, actor: Actor) => Promise<HireBooking[]>
  /** Whether this person may link this booking now: as `linkable` would offer it. */
  mayLink: (bookingId: string, actor: Actor) => Promise<boolean>
}
