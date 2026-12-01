// An opening's page (S6, BAR-41): what it was for and when, and its figures as Reports counts them.
// Every figure is its paid sales less refunds that went through.
import { first, refuse, useSetting } from '#kit'
import { refusals, stockUsed, takingsByCategory, takingsByMethod, topSellers, totals } from './takings'

export interface OpeningHead { id: string, outletId: string, outlet: string, operatingDay: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null, performanceId: string | null, show: string | null, startsAt: number | null }

export async function openingSummary(openingId: string) {
  const head = await first<OpeningHead>(
    `SELECT o.id, o.outlet_id AS outletId, t.name AS outlet, o.operating_day AS operatingDay, o.state, o.opened_at AS openedAt, o.closed_at AS closedAt,
            o.performance_id AS performanceId, pr.title AS show, p.starts_at AS startsAt
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id
       LEFT JOIN core_performances p ON p.id = o.performance_id LEFT JOIN core_productions pr ON pr.id = p.production_id
      WHERE o.id = ?`, openingId) ?? refuse('core.not-found', 'There is no such opening.', { status: 404 })
  const scope = { opening: openingId }
  const [sum, categories, methods, top, stock, refused] = await Promise.all([totals(scope), takingsByCategory(scope), takingsByMethod(scope), topSellers(scope), stockUsed(scope), refusals(scope)])
  return { opening: head, currency: await useSetting('core.locale.currency') as string, totals: sum, categories, methods, top, stock, refusals: refused }
}
