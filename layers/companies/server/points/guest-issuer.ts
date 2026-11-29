// Contract for companies.guest-issuer (spec part 4, BO-75): the selling module that turns a company's
// guest places into tickets and back. Box office contributes it; holding unnamed places comes with CO-26.
import type { UnitView } from '#kit'

export interface GuestRequest {
  performanceId: string
  /** The guest, made from a name and email by Identity's rule (G2). */
  accountId: string
  places: number
}

export interface GuestIssuer {
  /** Issues complimentary tickets in the unit and says the order; refuses the unit when none are left. */
  issue: (unit: UnitView, request: GuestRequest) => Promise<{ orderRef: string }>
  /** Cancels a guest's tickets (L4) as the company's doing, sending the guest the usual cancellation; nothing when already cancelled. */
  withdraw: (unit: UnitView, request: { orderRef: string, by: string | null }) => Promise<void>
}
