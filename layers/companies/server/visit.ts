// Your engagement (part 5, CO-20): what the contact owes, every date in time order (performances from
// core, the company's calls, a hire's room bookings), and the sales, only where the theatre lets them see them.
import { all, first, isRefusal, wordsFrom, type Actor } from '#kit'
import { readMeasure, type MeasureAnswer } from '#modules/core'
import type { EngagementVisit, VisitDate } from '../shared/views'
import type { Engagement } from './engagements'
import { hireBookings, hireSource } from './hires'
import { toDo } from './mine'
import catalogue from '../i18n/en-GB.json'

const say = wordsFrom(catalogue)

async function datesOf(engagement: Engagement): Promise<VisitDate[]> {
  const [performances, calls, bookings] = await Promise.all([
    engagement.productionId
      ? all<Omit<VisitDate, 'cancelled'> & { cancelled: number }>(`SELECT 'performance' AS kind, pr.title, s.name || ', ' || v.name AS place, p.starts_at AS startsAt, p.ends_at AS endsAt, p.state = 'cancelled' AS cancelled
          FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_venues v ON v.id = p.venue_id JOIN core_spaces s ON s.id = p.space_id
          WHERE p.production_id = ? AND p.state IN ('scheduled', 'completed', 'cancelled')`, engagement.productionId)
      : Promise.resolve([]),
    all<{ kind: string, label: string | null, place: string | null, startsAt: number, endsAt: number }>(`SELECT c.kind, c.label, s.name AS place, c.starts_at AS startsAt, c.ends_at AS endsAt
      FROM companies_calls c LEFT JOIN core_spaces s ON s.id = c.space_id WHERE c.engagement_id = ?`, engagement.id),
    hireBookings(engagement.id, await hireSource()),
  ])
  return [
    ...performances.map(p => ({ ...p, cancelled: !!p.cancelled })),
    ...calls.map(c => ({ kind: 'call' as const, title: c.kind === 'other' && c.label ? c.label : say(`companies.calls.kinds.${c.kind}`), place: c.place, startsAt: c.startsAt, endsAt: c.endsAt, cancelled: false })),
    ...bookings.map(b => ({ kind: 'booking' as const, title: b.title, place: b.place, startsAt: b.startsAt, endsAt: b.endsAt, cancelled: b.state === 'cancelled' || b.state === 'declined' })),
  ].sort((a, b) => a.startsAt - b.startsAt)
}

/** Box office's sold and gross for the production, through core; null to anyone the theatre has not given the figures. */
async function salesOf(engagement: Engagement, actor: Actor): Promise<EngagementVisit['sales']> {
  if (!engagement.productionId) return null
  const days = await first<{ from: string | null, to: string | null }>(`SELECT min(operating_day) AS "from", max(operating_day) AS "to" FROM core_performances
    WHERE production_id = ? AND state IN ('scheduled', 'completed')`, engagement.productionId)
  if (!days?.from || !days.to) return null
  const query = { from: days.from, to: days.to, scope: { production: engagement.productionId }, by: [] }
  const read = (id: string) => readMeasure(id, query, actor).catch((e: unknown) => {
    if (isRefusal(e) && e.code === 'core.access.denied') return null
    throw e
  })
  const [sold, gross] = await Promise.all([read('box-office.tickets-sold'), read('box-office.gross')])
  if (sold?.state !== 'ok' && gross?.state !== 'ok') return null
  const total = (answer: MeasureAnswer | null) => answer?.state === 'ok' ? answer.rows.reduce((n, r) => n + r.value, 0) : null
  const currency = (gross?.state === 'ok' ? gross.rows[0]?.currency : undefined) ?? engagement.currency
  return { sold: total(sold), grossMinor: total(gross), currency }
}

/** What the company's contact sees on Your engagement beyond the agreement itself. */
export async function engagementVisit(actor: Actor, engagement: Engagement): Promise<EngagementVisit> {
  const [owed, dates] = await Promise.all([actor.accountId ? toDo(actor.accountId) : [], datesOf(engagement)])
  return {
    toDo: owed.filter(o => o.engagementId === engagement.id).map(({ engagementId: _, ...o }) => o),
    dates,
    sales: await salesOf(engagement, actor),
  }
}
