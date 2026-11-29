// Part 3 "Check terms" (PD-22): a granted licence's terms against the production's performances. Each
// finding is a warning on the Rights tab and a readiness line, never a refusal.
import { all } from '#kit'
import type { LicenceRow, LicenceWarning } from '../shared/rights'

type Terms = Pick<LicenceRow, 'performancesLicensed' | 'licensedFrom' | 'licensedTo' | 'capacityLimit'>

export function warningsFor(terms: Terms, performances: { day: string, capacity: number | null }[]): LicenceWarning[] {
  const out: LicenceWarning[] = []
  if (terms.performancesLicensed != null && performances.length > terms.performancesLicensed)
    out.push({ code: 'too-many-performances', scheduled: performances.length, licensed: terms.performancesLicensed })
  const outside = performances.filter(p => (terms.licensedFrom && p.day < terms.licensedFrom) || (terms.licensedTo && p.day > terms.licensedTo)).length
  if (outside) out.push({ code: 'outside-dates', count: outside })
  const over = terms.capacityLimit == null ? 0 : performances.filter(p => p.capacity != null && p.capacity > terms.capacityLimit!).length
  if (over) out.push({ code: 'over-capacity', count: over, limit: terms.capacityLimit! })
  return out
}

/** The production's scheduled and completed performances, read once, for every licence on it. */
export async function termWarnings(productionId: string): Promise<(terms: Terms) => LicenceWarning[]> {
  const performances = await all<{ day: string, capacity: number | null }>(
    'SELECT operating_day AS day, capacity FROM core_performances WHERE production_id = ? AND state IN (\'scheduled\', \'completed\')', productionId)
  return terms => warningsFor(terms, performances)
}
