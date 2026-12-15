// The notice record reads a notice again while it may change by itself: while it goes out, and
// from shortly before a scheduled one is due, never for the days before (communications review, U5).
import { describe, expect, it } from 'vitest'
import { followAfter } from '../../app/utils/follow'

const NOW = Date.UTC(2026, 11, 2, 12)
const MINUTE = 60_000

describe('when the notice record starts following a notice', () => {
  it('follows one going out at once, and never one that has gone, was cancelled or is a draft', () => {
    expect(followAfter('preparing', null, NOW)).toBe(0)
    expect(followAfter('sending', null, NOW)).toBe(0)
    for (const state of ['draft', 'in-review', 'paused', 'sent', 'cancelled']) expect(followAfter(state, NOW + MINUTE, NOW)).toBeNull()
  })

  it('waits for a scheduled notice until a minute before it is due', () => {
    expect(followAfter('scheduled', NOW + 3 * 24 * 60 * MINUTE, NOW)).toBe(3 * 24 * 60 * MINUTE - MINUTE)
    expect(followAfter('scheduled', NOW + 30_000, NOW)).toBe(0)
    expect(followAfter('scheduled', NOW - MINUTE, NOW)).toBe(0)
  })
})
