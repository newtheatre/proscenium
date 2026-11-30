// What other modules may import as #modules/spaces (spec part 4): asking for a room as anyone would,
// and the bookings a module's own record makes and owns (SP-37). Only a module that lists spaces in
// requires may call them.
export { checkRequest } from './rules'
export type { AskInput, Verdict } from './rules'
export { bookingsOfOrigin, getBooking } from './bookings'
export type { Booking } from './bookings'
export { requestBookingOfOrigin, changeBookingOfOrigin, cancelBookingsOfOrigin } from './origin-bookings'
export type { Origin, OriginRequest, OriginAnswer } from './origin-bookings'
export { roomUse } from './room-use'
export type { RoomUse, RoomUseQuery } from './room-use'
