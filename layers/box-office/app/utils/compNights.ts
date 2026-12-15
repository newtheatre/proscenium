// The Complimentary tickets screen's performances: every comp in view grouped under the performance it is for.
import type { CompEntry } from '../composables/useComps'

/** How a performance stands against `box-office.comps.per-performance` once what is asked is counted. */
export type CompLimitStand = 'no-limit' | 'within' | 'near' | 'over'

export interface CompNight {
  performanceId: string
  show: string
  startsAt: number
  waiting: CompEntry[]
  yours: CompEntry[]
  given: CompEntry[]
  givenCount: number
  askedCount: number
  stand: CompLimitStand
}

const NEAR = 0.8 // not-policy: where the bar turns amber, a share of the limit
const tickets = (rows: CompEntry[]) => rows.reduce((sum, r) => sum + r.quantity, 0)

export function limitStand(given: number, asked: number, cap: number | null): CompLimitStand {
  if (cap === null) return 'no-limit'
  if (given + asked > cap) return 'over'
  return given + asked >= cap * NEAR ? 'near' : 'within'
}

/** Coming up soonest first; earlier ones latest first. Only performances with something to show appear. */
export function compNights(input: { waiting: CompEntry[], yours: CompEntry[], given: CompEntry[], cap: number | null, now: number }): { coming: CompNight[], earlier: CompNight[] } {
  const nights = new Map<string, CompNight>()
  const put = (r: CompEntry, list: 'waiting' | 'yours' | 'given') => {
    let night = nights.get(r.performanceId)
    if (!night) {
      night = { performanceId: r.performanceId, show: r.show, startsAt: r.startsAt, waiting: [], yours: [], given: [], givenCount: 0, askedCount: 0, stand: 'no-limit' }
      nights.set(r.performanceId, night)
    }
    night[list].push(r)
  }
  for (const r of input.waiting) put(r, 'waiting')
  for (const r of input.yours) put(r, 'yours')
  for (const r of input.given) put(r, 'given')
  for (const night of nights.values()) {
    night.given.sort((a, b) => b.createdAt - a.createdAt)
    night.givenCount = tickets(night.given)
    night.askedCount = tickets(night.waiting)
    night.stand = limitStand(night.givenCount, night.askedCount, input.cap)
  }
  const all = [...nights.values()]
  return {
    coming: all.filter(n => n.startsAt >= input.now).sort((a, b) => a.startsAt - b.startsAt),
    earlier: all.filter(n => n.startsAt < input.now).sort((a, b) => b.startsAt - a.startsAt),
  }
}
