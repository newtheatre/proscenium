// Room bookings' lines on core's confirmation of a change (SP-34, rules L1 and C6): how many bookings
// a rescheduled or moved performance would move aside, and how many a space no longer run would
// leave to be placed with its owner. It warns; it never refuses.
import { sql, type SQL } from 'drizzle-orm'
import { first, wordsFrom, type Actor } from '#kit'
import type { ChangeImpact } from '#modules/core'
import { displacedCount, displacedIds } from '../../displace'
import { bookingLinks } from '../../links'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)
const NAMED = 3 // not-policy: how many agreed bookings the confirmation names before counting the rest

/** Bookings moved aside that another module has agreed on, such as confirmed hires: a few named, the rest counted. */
async function agreedLines(where: SQL, actor: Actor): Promise<string[]> {
  const agreed = (await bookingLinks(await displacedIds(where), actor)).filter(l => l.agreed)
  const rest = agreed.length - NAMED
  return [
    ...agreed.slice(0, NAMED).map(l => say('spaces.impact.agreed', { what: l.what })),
    ...(rest > 0 ? [say('spaces.impact.agreed-more', { count: rest })] : []),
  ]
}

export default {
  async impact(change, actor) {
    if (change.record.type === 'core.space' && change.kind === 'space.managed') {
      if (change.to?.managed !== false) return []
      const where = sql`b.bookable_id IN (SELECT id FROM spaces_bookables WHERE kind = 'space' AND space_id = ${change.record.id})`
      const { bookings, requests } = await displacedCount(where)
      return [
        ...(bookings ? [say('spaces.impact.external', { count: bookings })] : []),
        ...(bookings || requests ? await agreedLines(where, actor) : []),
      ]
    }
    if (change.record.type !== 'core.performance' || (change.kind !== 'reschedule' && change.kind !== 'move')) return []
    const now = await first<{ space_id: string, starts_at: number, ends_at: number }>('SELECT space_id, starts_at, ends_at FROM core_performances WHERE id = ?', change.record.id)
    if (!now) return []
    const spaceId = change.to?.spaceId ?? now.space_id
    const from = change.to?.startsAt ?? now.starts_at
    const to = change.to?.endsAt ?? now.ends_at
    const where = sql`b.bookable_id IN (SELECT id FROM spaces_bookables WHERE kind = 'space' AND space_id = ${spaceId}) AND b.starts_at < ${to} AND b.ends_at > ${from}`
    const counted = await displacedCount(where)
    return [
      ...(counted.bookings ? [say('spaces.impact.bookings', { count: counted.bookings })] : []),
      ...(counted.requests ? [say('spaces.impact.requests', { count: counted.requests })] : []),
      ...(counted.bookings || counted.requests ? await agreedLines(where, actor) : []),
    ]
  },
} satisfies ChangeImpact
