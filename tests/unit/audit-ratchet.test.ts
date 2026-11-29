// The audit ratchet (U10): what the integration files saw, merged and judged against the baseline.
import { describe, expect, it } from 'vitest'
import { judge, merge } from '../audit/reporter'

describe('the audit ratchet', () => {
  it('adds up what each file saw', () => {
    expect(merge([{ 'route POST /a': { units: 2, bare: 1 } }, { 'route POST /a': { units: 1, bare: 0 }, 'job b': { units: 1, bare: 0 } }]))
      .toEqual({ 'route POST /a': { units: 3, bare: 1 }, 'job b': { units: 1, bare: 0 } })
  })

  it('refuses a new unaudited source and a listed one that is now audited, and ignores what the run never saw', () => {
    const seen = { 'route POST /new': { units: 1, bare: 1 }, 'route POST /listed': { units: 2, bare: 2 }, 'job fixed': { units: 3, bare: 0 } }
    expect(judge(seen, { bare: ['route POST /listed', 'job fixed', 'task unseen'] })).toEqual({ added: ['route POST /new'], stale: ['job fixed'] })
  })
})
