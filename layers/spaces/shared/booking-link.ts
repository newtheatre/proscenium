// What another module holds a room booking for (spaces.booking-link): the contract's answer, read
// by the booking's page and dialogs as it is.
export interface BookingLink {
  bookingId: string
  /** Plain words finishing "This booking is for …", such as "Acme Players' hire (Spring gala)". */
  what: string
  /** Where this person reads the record it is for; null when they may not. */
  to: string | null
  /** Changing or cancelling the booking unsettles something agreed, such as a confirmed hire. */
  agreed: boolean
}
