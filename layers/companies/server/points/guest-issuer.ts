// Contract for companies.guest-issuer (spec part 4, BO-75): the selling module that turns a company's
// guest places into tickets and back, and holds the unnamed ones off sale until the deadline (L1, CO-26).
import type { UnitView } from '#kit'

export interface GuestRequest {
  performanceId: string
  /** The guest, made from a name and email by Identity's rule (G2). */
  accountId: string
  places: number
  /** The allocation's hold, whose places the guest takes first. */
  holdRef?: string | null
}

export interface GuestIssuer {
  /** Issues complimentary tickets in the unit and says the order; refuses the unit when none are left. */
  issue: (unit: UnitView, request: GuestRequest) => Promise<{ orderRef: string }>
  /** Cancels a guest's tickets (L4) as the company's doing, sending the guest the usual cancellation; nothing when already cancelled. With a hold, the places go back to it. */
  withdraw: (unit: UnitView, request: { orderRef: string, by: string | null, holdRef?: string | null }) => Promise<void>
  /** L1: takes up to `places` off sale for the company, labelled for it (fewer when fewer are free). */
  hold: (unit: UnitView, request: { performanceId: string, places: number, label: string }) => Promise<{ holdRef: string }>
  /** Keeps a hold at `places`, as a later agreement changes the number or a guest is named. */
  resize: (unit: UnitView, request: { holdRef: string, performanceId: string, places: number }) => Promise<void>
  /** L5: puts a hold's places back on general sale. */
  release: (unit: UnitView, request: { holdRef: string }) => Promise<void>
}
