// CO-52: guest names read as past their deadline from the time itself, before the deadline task closes them.
import { describe, expect, it } from 'vitest'
import { guestPhase } from '../../app/utils/guestPhase'

describe('guestPhase', () => {
  const due = 1_000_000
  it('is due before the deadline and passed from it, whatever the stored state says', () => {
    expect(guestPhase({ state: 'open', namesDueAt: due }, due - 1)).toBe('due')
    expect(guestPhase({ state: 'open', namesDueAt: due }, due)).toBe('passed')
    expect(guestPhase({ state: 'closed', namesDueAt: due }, due - 1)).toBe('passed')
  })
  it('says released places are released', () => {
    expect(guestPhase({ state: 'released', namesDueAt: due }, due - 1)).toBe('released')
  })
})
