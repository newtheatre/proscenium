// document-state (test plan, the register): a document's state comes from its dates and sign-offs alone.
import { describe, expect, it } from 'vitest'
import { documentState } from '../../server/register/state'

const signed = { retired: false, current: 1, nextReviewOn: '2026-09-30' }

describe('a document\'s state', () => {
  it('is draft with nothing in force, and retired over everything else', () => {
    expect(documentState({ retired: false, current: null, nextReviewOn: null }, '2026-08-01', 30)).toBe('draft')
    expect(documentState({ ...signed, retired: true }, '2026-08-01', 30)).toBe('retired')
  })

  it('is current with no review date, or one beyond the warning', () => {
    expect(documentState({ ...signed, nextReviewOn: null }, '2026-08-01', 30)).toBe('current')
    expect(documentState(signed, '2026-08-30', 30)).toBe('current')
  })

  it('is review due from the warning to the review date itself, and lapsed the day after', () => {
    expect(documentState(signed, '2026-08-31', 30)).toBe('review-due')
    expect(documentState(signed, '2026-09-30', 30)).toBe('review-due')
    expect(documentState(signed, '2026-10-01', 30)).toBe('lapsed')
  })
})
