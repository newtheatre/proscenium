// The words for where a performance's sales stand, the same on the Performances list and on the
// performance's own set-up: "Not set up" until a section has seats, then "Not on sale" until it is
// put on sale, then the sales record's own state.
export type SaleState = 'draft' | 'on_sale' | 'paused' | 'closed'

const TONES = { draft: 'neutral', on_sale: 'success', paused: 'warning', closed: 'neutral' } as const

export function saleStateBadge(sales: SaleState | null, seats: number, t: (key: string) => string): { tone: 'neutral' | 'success' | 'warning', label: string } {
  if (!sales || (sales === 'draft' && seats <= 0)) return { tone: 'neutral', label: t('box-office.performances.not-set-up') }
  return { tone: TONES[sales], label: t(`box-office.performances.sales.${sales}`) }
}

/** A night's seats in every section and how many of them are taken. */
export function seatsTaken(pools: { capacity: number, claimed: number }[]): { taken: number, capacity: number } {
  return { taken: pools.reduce((sum, p) => sum + p.claimed, 0), capacity: pools.reduce((sum, p) => sum + p.capacity, 0) }
}

/** Where a night's run is set up: its seats and prices are the run's. */
export const runSetUpUrl = (productionId: string) => `/console/box-office/performances/run/${encodeURIComponent(productionId)}`

/** What a night still needs before it can go on sale, each with where it is put right. */
export function nightChecks(checklist: { code: string, done: boolean }[], runUrl: string, t: (key: string) => string): { id: string, done: boolean, sentence: string, link?: string }[] {
  return checklist.map(c => ({
    id: c.code,
    done: c.done,
    sentence: t(`box-office.setup.check.${c.code}`),
    link: c.code === 'payment' ? '/admin/modules/payments/providers' : c.code === 'capacity' || c.code === 'prices' ? runUrl : undefined,
  }))
}
