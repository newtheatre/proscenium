// Sample set box-office.door-counts (Practice mode, part 4): the door counter's presses for what is
// on now in the practice season, filling each space to a different share so control shows every state.
import { all, definePracticeSample } from '#kit'
import { headcountTaps } from '../../db/schema'

const SHARES = [0.5, 0.92, 1, 0.3] // not-policy: under, past the warning, at capacity, and quiet
const PRESS = 10 // not-policy: a practice press counts ten in
const MINUTE = 60_000 // not-policy: a minute in milliseconds

export default definePracticeSample({
  after: ['core.busy-day'],
  async seed(unit, { staffId, startedAt, results }) {
    const onNow = await all<{ id: string, capacity: number | null }>(`SELECT p.id, coalesce(p.capacity, pr.capacity, s.default_capacity) AS capacity
      FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_spaces s ON s.id = p.space_id
      WHERE pr.season_id = ?1 AND p.starts_at <= ?2 AND p.ends_at > ?2 ORDER BY p.starts_at, p.space_id`, results.season!, startedAt)
    const rows = onNow.flatMap((p, i) => {
      const people = Math.round((p.capacity ?? 0) * SHARES[i % SHARES.length]!)
      const presses = Array.from({ length: Math.ceil(people / PRESS) }, (_, n) => Math.min(PRESS, people - n * PRESS))
      return presses.map((quantity, n) => ({ performanceId: p.id, kind: 'in' as const, quantity, tappedBy: staffId, deviceLabel: null, tappedAt: startedAt - (presses.length - n) * MINUTE, receivedAt: startedAt, offline: false }))
    })
    if (rows.length) unit.insertSet(headcountTaps, rows)
    return undefined
  },
})
