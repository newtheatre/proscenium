// Contract for inventory.diary (INV-41): another module's uses of an item, such as Spaces' room
// bookings, which a loan must not overlap. The predicate rides on every promising statement (C2).
import type { SQL } from 'drizzle-orm'

export interface DiaryBlocker { kind: string, startsAt: number, endsAt: number, title: string, link?: string }

export interface Diary {
  /** Of these items, the ones this diary has uses for at all. */
  covers: (itemIds: string[]) => Promise<string[]>
  /** True when the item has no use in this diary over [from, to); the item may be a column. */
  freePredicate: (itemId: string | SQL, from: number | SQL, to: number | SQL) => SQL
  /** The uses in the way, for a screen that names them. */
  blockers: (itemId: string, from: number, to: number) => Promise<DiaryBlocker[]>
}
