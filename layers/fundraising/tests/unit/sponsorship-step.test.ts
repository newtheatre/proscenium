// Withdrawing a sponsorship asks why (part 3, as GR3 does for a grant); agreeing asks nothing more.
import { describe, expect, it } from 'vitest'
import { sponsorshipStep } from '../../server/sponsorship-step'

describe('sponsorshipStep', () => {
  it('needs a reason to withdraw, trimmed and at most 500 characters', () => {
    expect(sponsorshipStep.safeParse({ step: 'withdraw' }).success).toBe(false)
    expect(sponsorshipStep.safeParse({ step: 'withdraw', reason: '  ' }).success).toBe(false)
    expect(sponsorshipStep.safeParse({ step: 'withdraw', reason: 'x'.repeat(501) }).success).toBe(false)
    expect(sponsorshipStep.parse({ step: 'withdraw', reason: ' Budget cut. ' })).toEqual({ step: 'withdraw', reason: 'Budget cut.' })
  })

  it('agrees with nothing more, and refuses a reason there', () => {
    expect(sponsorshipStep.parse({ step: 'agree' })).toEqual({ step: 'agree' })
    expect(sponsorshipStep.safeParse({ step: 'agree', reason: 'Why' }).success).toBe(false)
  })
})
