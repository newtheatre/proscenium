// The audit ratchet (U10): what the integration files saw, merged and judged against the baseline.
import { describe, expect, it } from 'vitest'
import { judge, merge } from '../audit/reporter'
import { handlerSpan, judgeReach, reached } from '../audit/reach'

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

describe('what no test reaches', () => {
  const at = (from: number, to: number) => ({ start: { line: from, column: 0 }, end: { line: to, column: 1 } })
  const route = 'import { defineRoute } from \'#kit\'\n\nexport default defineRoute({\n  ability: \'a.b\',\n  record: e => [\'a\', e.path],\n}, async ({ unit }) => {\n  unit.audit({ action: \'update\' })\n})\n'

  it('finds the handler a define call is given', () => {
    expect(handlerSpan(route)).toEqual({ from: 6, to: 8 })
    expect(handlerSpan('import h from \'./h\'\nexport default defineJob(h)\n')).toBeUndefined()
  })

  it('counts a source reached only when its handler ran, not when a refusal stopped it first', () => {
    const coverage = { statementMap: { 0: at(3, 6), 1: at(5, 5), 2: at(7, 7) }, s: { 0: 1, 1: 1, 2: 0 } }
    expect(reached(coverage, { from: 6, to: 8 })).toBe(false)
    expect(reached({ ...coverage, s: { 0: 1, 1: 1, 2: 3 } }, { from: 6, to: 8 })).toBe(true)
    expect(reached(undefined, undefined)).toBe(false)
  })

  it('refuses a new unreached source and a listed one a test now reaches', () => {
    expect(judgeReach(['a.post.ts', 'new.post.ts'], ['a.post.ts', 'reached.post.ts']))
      .toEqual({ added: ['new.post.ts'], stale: ['reached.post.ts'] })
  })
})
