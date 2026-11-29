// What one day's timetable adds for its filters (TT-6, TT-7): each performance's published
// collections, access features, public line-up and how to get in, read for the whole day at once.
import { all, nowMs } from '#kit'
import { bookingActions, collectionsFor, lineUpsFor, priceSummaries } from '#modules/core'
import type { PriceSummary, ShownBooking } from '#modules/core'
import type { GetIn, TimetableEntry } from '../shared/timetable'

interface Booking { id: string, productionId: string, startsAt: number, endsAt: number, capacity: number | null, ownUrl: string | null, productionUrl: string | null, state: string, live: number }

/** TT-7: just turn up, free, tickets, full or book elsewhere; nothing for an event past booking. */
function getIn(answer: ShownBooking | undefined, price: PriceSummary | undefined): GetIn | null {
  if (!answer) return 'turn-up'
  if (answer.external) return 'elsewhere'
  if (answer.state === 'sold-out') return 'full'
  if (answer.state === 'closed') return null
  return price && price.fromMinor === 0 && (price.toMinor ?? 0) === 0 ? 'free' : 'tickets'
}

async function bookingsOf(ids: readonly string[]) {
  return all<Booking>(`SELECT p.id, p.production_id AS productionId, p.starts_at AS startsAt, p.ends_at AS endsAt, p.capacity, p.external_booking_url AS ownUrl, pr.external_booking_url AS productionUrl,
      p.state, pr.state = 'published' AND p.ends_at > ?2 AS live
    FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id WHERE p.id IN (SELECT value FROM json_each(?1))`, JSON.stringify(ids), nowMs())
}

async function accessOf(ids: readonly string[]) {
  const out = new Map<string, { id: string, label: string }[]>()
  for (const a of await all<{ performanceId: string, id: string, label: string }>(`SELECT a.performance_id AS performanceId, t.id, t.label
    FROM core_performance_access a JOIN core_terms t ON t.id = a.term_id WHERE a.performance_id IN (SELECT value FROM json_each(?)) ORDER BY t.sort, t.id`, JSON.stringify(ids)))
    out.set(a.performanceId, [...(out.get(a.performanceId) ?? []), { id: a.id, label: a.label }])
  return out
}

export async function withDetails(entries: TimetableEntry[]): Promise<TimetableEntry[]> {
  if (!entries.length) return entries
  const ids = entries.map(e => e.id)
  const rows = await bookingsOf(ids)
  const byId = new Map(rows.map(r => [r.id, r]))
  const productions = [...new Set(rows.map(r => r.productionId))]
  const bookable = rows.filter(r => r.state === 'scheduled' && r.live)
  const [collections, access, lineUps, answers, prices] = await Promise.all([
    collectionsFor(productions, { publishedOnly: true }),
    accessOf(ids),
    lineUpsFor(ids, { publicOnly: true }),
    bookingActions(bookable.map(r => ({ id: r.id, productionId: r.productionId, startsAt: r.startsAt, endsAt: r.endsAt, capacity: r.capacity, externalBookingUrl: r.ownUrl, productionBookingUrl: r.productionUrl }))),
    priceSummaries(productions),
  ])
  return entries.map((e) => {
    const row = byId.get(e.id)!
    const open = bookable.includes(row)
    return {
      ...e,
      collections: (collections.get(row.productionId) ?? []).map(c => ({ id: c.id, name: c.name })),
      access: access.get(e.id) ?? [],
      lineUp: (lineUps.get(e.id) ?? []).map(i => i.name),
      getIn: open ? getIn(answers[e.id], prices[row.productionId]) : null,
    }
  })
}
