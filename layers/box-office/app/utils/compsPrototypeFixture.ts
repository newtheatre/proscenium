// PROTOTYPE (spike/comps-page-variants): a fixed theatre-week of comps so every variant shows the same busy screen.
import type { CompEntry, CompsScreen } from '../composables/useComps'

const at = (d: number, m: number, h: number, min = 0) => Date.UTC(2026, m - 1, d, h, min)
const P = {
  pip10: { performanceId: 'perf_pip10', show: 'Pippin', startsAt: at(10, 12, 19, 30) },
  pip11: { performanceId: 'perf_pip11', show: 'Pippin', startsAt: at(11, 12, 19, 30) },
  pip12m: { performanceId: 'perf_pip12m', show: 'Pippin', startsAt: at(12, 12, 14, 30) },
  pip12: { performanceId: 'perf_pip12', show: 'Pippin', startsAt: at(12, 12, 19, 30) },
  lear18: { performanceId: 'perf_lear18', show: 'King Lear', startsAt: at(18, 12, 19, 30) },
  lear19: { performanceId: 'perf_lear19', show: 'King Lear', startsAt: at(19, 12, 19, 30) },
  cab28: { performanceId: 'perf_cab28', show: 'Cabaret', startsAt: at(28, 11, 19, 30) },
}
let n = 0
function e(perf: typeof P[keyof typeof P], o: Partial<CompEntry> & Pick<CompEntry, 'state' | 'quantity' | 'forName' | 'reason' | 'requestedBy'>): CompEntry {
  n += 1
  return {
    id: `comp_${n}`, createdAt: perf.startsAt - 86_400_000 * (3 + (n % 4)), decidedAt: null, orderId: null, reference: null, band: 'Stalls',
    decidedBy: null, route: 'asked', reservation: null, company: null, companyAllowance: null, openable: true, ...perf, ...o,
  }
}

export function compsPrototypeFixture(): CompsScreen {
  n = 0
  const waiting = [
    e(P.lear19, { state: 'requested', quantity: 3, forName: 'Ash Reid', reason: 'Production team', requestedBy: 'Tom Becker', givenSoFar: 0 }),
    e(P.pip11, { state: 'requested', quantity: 2, forName: 'Nina Cole', reason: 'Press', requestedBy: 'Priya Shah', givenSoFar: 8 }),
    e(P.pip12, { state: 'requested', quantity: 2, forName: 'Sam Field', reason: 'Press', requestedBy: 'Sam Field', company: 'Nottingham Post', companyAllowance: 4, companyUsed: 2, givenSoFar: 2 }),
    e(P.pip10, { state: 'requested', quantity: 1, forName: 'Lee Hart', reason: 'Cast', requestedBy: 'Sam Okafor', route: 'booking', reservation: 'KD4P2QXR', reference: 'KD4P2QXR', orderId: 'ord_kd4', givenSoFar: 3 }),
  ]
  const mine = [
    e(P.lear18, { state: 'requested', quantity: 2, forName: 'Kit Evans', reason: 'Press', requestedBy: 'Jo Marsh' }),
    e(P.pip12m, { state: 'withdrawn', quantity: 1, forName: 'Alex Moore', reason: 'Friends and family', requestedBy: 'Jo Marsh' }),
  ]
  const decided = [
    e(P.pip12m, { state: 'declined', quantity: 4, forName: 'Jordan Lane', reason: 'Friends and family', requestedBy: 'Tom Becker', decidedBy: 'Jo Marsh' }),
  ]
  const issued = (perf: typeof P[keyof typeof P], o: Parameters<typeof e>[1] & { ref: string }) =>
    e(perf, { ...o, state: 'issued', orderId: `ord_${o.ref}`, reference: o.ref, decidedAt: perf.startsAt - 86_400_000 })
  const given = [
    issued(P.pip10, { quantity: 2, forName: 'Gail Porter', reason: 'Cast', requestedBy: 'Sam Okafor', route: 'booking', ref: 'YWXWG7BW' }),
    issued(P.pip10, { quantity: 1, forName: 'Dan Mills', reason: 'Crew', requestedBy: 'Tom Becker', decidedBy: 'Ellis Grant', ref: 'H3RQ8MNA' }),
    issued(P.pip11, { quantity: 2, forName: 'Ruth Allen', reason: 'Press', requestedBy: 'Priya Shah', decidedBy: 'Ellis Grant', ref: 'B7TX2KLP' }),
    issued(P.pip11, { quantity: 4, forName: 'Mo Patel', reason: 'Production team', requestedBy: 'Tom Becker', decidedBy: 'Jo Marsh', ref: 'Q9WDE4ZT' }),
    issued(P.pip11, { quantity: 2, forName: 'Chris Dunn', reason: 'Cast', requestedBy: 'Sam Okafor', route: 'booking', ref: 'MN5CV8RY' }),
    issued(P.pip12, { quantity: 2, forName: 'Bea Lowe', reason: 'Press', requestedBy: 'Bea Lowe', decidedBy: 'Ellis Grant', company: 'Nottingham Post', companyAllowance: 4, ref: 'ZP2KJ6WE' }),
    issued(P.lear18, { quantity: 2, forName: 'Ivy Shaw', reason: 'Crew', requestedBy: 'Jo Marsh', ref: 'TR8LM3QA' }),
    issued(P.cab28, { quantity: 3, forName: 'Hal Green', reason: 'Cast', requestedBy: 'Sam Okafor', route: 'booking', ref: 'FG4HN7XC' }),
    issued(P.cab28, { quantity: 2, forName: 'Rae Kim', reason: 'Press', requestedBy: 'Priya Shah', decidedBy: 'Ellis Grant', ref: 'LK9PW2DS' }),
  ]
  const bands = [{ id: 'band_stalls', name: 'Stalls' }, { id: 'band_balcony', name: 'Balcony' }]
  const performances = [P.pip10, P.pip11, P.pip12m, P.pip12, P.lear18, P.lear19].map(p => ({ id: p.performanceId, title: p.show, label: null, startsAt: p.startsAt, bands }))
  return { mine, waiting, decided, given, performances, needsApproval: true, cap: 10, now: at(9, 12, 17) }
}
