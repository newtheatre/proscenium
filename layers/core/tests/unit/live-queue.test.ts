// Live mode's write queue (useLiveQueue, interface part 2): a refusal that will not change leaves the
// queue rather than jamming it, and nothing older than the idempotency window is ever sent.
import { describe, expect, it } from 'vitest'
import { confirmBatch, dismissRefused, emptyQueue, fromStored, isFinal, nextBatch, refuseBatch } from '../../app/utils/liveQueue'

const HOUR = 3_600_000
const now = 100 * HOUR
const keepFor = 48 * HOUR

describe('the live write queue', () => {
  it('tells a refusal that will not change from a failure to reach the site', () => {
    expect([400, 403, 404, 409, 422].map(isFinal)).toEqual([true, true, true, true, true])
    expect([0, 408, 429, 500, 502, 503].map(isFinal)).toEqual([false, false, false, false, false, false])
  })

  it('moves a refused batch aside with its reason, so the writes after it still go', () => {
    let kept = { ...emptyQueue<string>(), items: [{ item: 'a', at: now }] }
    kept = nextBatch(kept, now, keepFor, 'old')
    kept = { ...kept, items: [{ item: 'b', at: now }] }
    kept = refuseBatch(kept, 'Your shift has ended.')
    expect(kept.sending).toBeNull()
    expect(kept.refused).toEqual([{ items: ['a'], reason: 'Your shift has ended.' }])
    kept = nextBatch(kept, now, keepFor, 'old')
    expect(kept.sending?.map(e => e.item)).toEqual(['b'])
    kept = confirmBatch(kept)
    expect(kept).toEqual({ items: [], sending: null, refused: [{ items: ['a'], reason: 'Your shift has ended.' }] })
    expect(dismissRefused(kept)).toEqual(emptyQueue())
  })

  it('never sends a write older than the idempotency window, and says why', () => {
    const kept = nextBatch({ items: [{ item: 'old', at: now - 49 * HOUR }, { item: 'new', at: now - HOUR }], sending: null, refused: [] }, now, keepFor, 'Too old to send.')
    expect(kept.sending?.map(e => e.item)).toEqual(['new'])
    expect(kept.refused).toEqual([{ items: ['old'], reason: 'Too old to send.' }])
    // A batch left on its way when the page closed is held to the same limit.
    const resumed = nextBatch({ items: [], sending: [{ item: 'stale', at: now - 72 * HOUR }], refused: [] }, now, keepFor, 'Too old to send.')
    expect(resumed.sending).toBeNull()
    expect(resumed.refused).toEqual([{ items: ['stale'], reason: 'Too old to send.' }])
  })

  it('reads the older stored shape, which kept bare items, as written now', () => {
    expect(fromStored<string>({ items: ['a'], sending: ['b'] }, now)).toEqual({ items: [{ item: 'a', at: now }], sending: [{ item: 'b', at: now }], refused: [] })
    expect(fromStored<string>('nonsense', now)).toEqual(emptyQueue())
  })
})
