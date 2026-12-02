// A booking as its link shows it (GET /api/box-office/orders/link), for the pages that show one:
// Your booking, the confirmation screen and the screen after booking.

/** `unnamed` where there is one kind of ticket to book, so its name is left out as Choose tickets leaves it out. */
export interface BookingLine { id: string, performanceId: string, ticketType: string, band: string | null, amountMinor: number, unnamed?: true }
export interface BookingTicket { lineId: string, number: string, doorCode: string | null, admitted: boolean }
export interface BookingShow { title: string, productionSlug: string, startsAt: number, endsAt: number, venue: string, venueSlug: string | null, address: string | null, cancelled: boolean, /** Absent from an answer cached before it was added. */ latecomers?: string }
export interface BookingView {
  accountUnclaimed?: boolean
  orderId: string
  reference: string
  state: string
  currency: string
  totalMinor: number
  amountDueMinor: number
  releaseAt: number | null
  lines: BookingLine[]
  buyerCancel: { feeMinor: number, until: number } | null
  /** Whether the buyer may swap tickets here (BO-55): the fee for each paid ticket, the cut-off and the performances offered. */
  buyerExchange?: { feeMinor: number, until: number, to: { performanceId: string, startsAt: number }[] } | null
  tickets?: BookingTicket[]
  show?: BookingShow | null
  /** Passes bought with the booking; `buyers` while the buyer still holds it. */
  passes?: BookingPass[]
  /** What was paid for beside the tickets, such as a gift, each as its own module words it. */
  extras?: { label: string, amountMinor: number }[]
  /** The booking fee in the total, when the theatre charges one (BO-15). */
  bookingFeeMinor?: number
}

export interface BookingPass { id: string, name: string, priceName: string, code: string | null, buyers: boolean }

/** What the server answers when a booking is made, free or reserved, as the screen after it shows it. */
export interface BookingDoneOutcome {
  state: 'confirmed' | 'reserved'
  reference: string
  /** Opens the booking (the link in the email). */
  token?: string
  deskCode?: string
  amountDueMinor?: number
  currency?: string
  accountLinkSent?: boolean
}

/** A line's name: its part of the house, such as a wheelchair space, where the production has more than one. */
export const bookingLineName = (l: Pick<BookingLine, 'band' | 'ticketType' | 'unnamed'>) => (l.unnamed ? '' : l.band ? `${l.band}, ${l.ticketType}` : l.ticketType)

/** "2 × Full price", or "2 tickets" where the kind goes unnamed (an empty label). */
export const ticketsLine = (t: ReturnType<typeof useT>['t'], count: number, label: string) => (label ? t('box-office.basket.line', { count, label }) : t('box-office.basket.tickets', { count }))

/** The lines grouped by what they are, with how many and what they cost together. */
export function groupedBookingLines(lines: readonly BookingLine[]): { label: string, count: number, amountMinor: number }[] {
  const grouped = new Map<string, { label: string, count: number, amountMinor: number }>()
  for (const l of lines) {
    const label = bookingLineName(l)
    const row = grouped.get(label) ?? { label, count: 0, amountMinor: 0 }
    row.count++
    row.amountMinor += l.amountMinor
    grouped.set(label, row)
  }
  return [...grouped.values()]
}

/** The performance as a calendar event, for "Add to calendar" (calendarFile makes the file). */
export function bookingEvent(show: BookingShow, reference: string, url: string, description: string) {
  const location = [show.venue, show.address].filter(Boolean).join(', ')
  return { uid: reference, title: show.title, startsAt: show.startsAt, endsAt: show.endsAt, location, description, url }
}

interface CheckoutLine { bandId: string, ticketTypeId: string, amountMinor: number, listMinor?: number, pass?: string }
interface CheckoutPassSale { name: string, priceName: string, amountMinor: number, fresh: boolean }

/**
 * Check and pay's lines, keyed by what each groups (U4): passes paid for with the booking first, then
 * each kind of ticket at its price before any promo code. `names` holds each band and type's words.
 */
export function checkoutLines<S extends CheckoutPassSale>(
  basket: { lines: readonly CheckoutLine[], promo?: unknown },
  names: ReadonlyMap<string, string>,
  sales: readonly S[],
  saleLabel: (sale: S) => string,
): { key: string, label: string, count: number, amountMinor: number }[] {
  const grouped = new Map<string, { key: string, label: string, count: number, amountMinor: number }>()
  for (const l of basket.lines) {
    const kindKey = `${l.bandId} ${l.ticketTypeId}`
    const key = l.pass ? `pass ${l.pass} ${kindKey}` : kindKey
    // A pass's entry goes by the pass's name, with the kind of space when it is a wheelchair space (BO-64).
    const kind = names.get(kindKey)
    const row = grouped.get(key) ?? { key, label: l.pass ? (kind ? `${l.pass}, ${kind}` : l.pass) : kind ?? '', count: 0, amountMinor: 0 }
    row.count++
    row.amountMinor += basket.promo && !l.pass ? (l.listMinor ?? l.amountMinor) : l.amountMinor
    grouped.set(key, row)
  }
  return [...sales.map((s, i) => ({ key: `sale ${i}`, label: saleLabel(s), count: 1, amountMinor: s.amountMinor })), ...grouped.values()]
}
