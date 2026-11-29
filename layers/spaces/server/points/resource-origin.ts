// Contract for spaces.resource-origin (SP-50): a module whose records can be booked as resources,
// such as Inventory's items. Spaces keeps the diary; the origin says what the thing is and when it is free.
import type { SQL } from 'drizzle-orm'

export interface OriginDescription {
  id: string
  /** What the bookable is called, such as the item's tag and name. */
  name: string
  homeVenueId: string | null
  /** Requirement references for whoever books it (rule P13). */
  requirements: string[]
  /** Whether it can be booked at all now. */
  usable: boolean
}

export interface ResourceOrigin {
  /** The record type it answers for, such as `inventory.item`. */
  recordType: string
  describe: (ids: string[]) => Promise<OriginDescription[]>
  /** Builds, now, the test that the origin is free of its own uses over [from, to), for every confirming statement (C2). */
  freePredicate: (originId: string) => Promise<(from: number | SQL, to: number | SQL) => SQL>
}
