// SP-51, B3: a bookable item's confirmed room bookings, so a loan never overlaps them. The predicate
// goes on Inventory's promising statement, set-wise when the item is a column.
import { sql, type SQL } from 'drizzle-orm'
import { all, wordsFrom } from '#kit'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

const ORIGIN = 'inventory.item:'

export default {
  async covers(itemIds: string[]): Promise<string[]> {
    const rows = await all<{ origin: string }>('SELECT origin FROM spaces_bookables WHERE state <> \'archived\' AND origin IN (SELECT ? || value FROM json_each(?))', ORIGIN, JSON.stringify(itemIds))
    return rows.map(r => r.origin.slice(ORIGIN.length))
  },
  freePredicate(itemId: string | SQL, from: number | SQL, to: number | SQL): SQL {
    return sql`NOT EXISTS (SELECT 1 FROM spaces_bookings o JOIN spaces_bookables k ON k.id = o.bookable_id
      WHERE k.origin = ${ORIGIN} || ${itemId} AND o.state = 'confirmed' AND o.starts_at < ${to} AND o.ends_at > ${from})`
  },
  async blockers(itemId: string, from: number, to: number) {
    const rows = await all<{ id: string, starts_at: number, ends_at: number }>(`SELECT o.id, o.starts_at, o.ends_at FROM spaces_bookings o JOIN spaces_bookables k ON k.id = o.bookable_id
      WHERE k.origin = ? AND o.state = 'confirmed' AND o.starts_at < ? AND o.ends_at > ? ORDER BY o.starts_at`, ORIGIN + itemId, to, from)
    return rows.map(r => ({ kind: 'booking', startsAt: r.starts_at, endsAt: r.ends_at, title: say('spaces.origin.booked'), link: '/members/spaces' }))
  },
}
