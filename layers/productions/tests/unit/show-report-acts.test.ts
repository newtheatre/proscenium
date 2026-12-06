// PD-49: the next tap knows the show's act count, from a report that ran to the end, and calls the last act's down "Curtain down".
import { describe, expect, it } from 'vitest'
import { actsOf, nextTiming } from '../../shared/show-reports'

const tap = (kind: string, act = 1) => ({ kind, act }) as Parameters<typeof nextTiming>[0][number]

describe('nextTiming', () => {
  it('goes act by act with no count known, as before', () => {
    expect(nextTiming([])).toEqual({ kind: 'act-up', act: 1 })
    expect(nextTiming([tap('act-up')])).toEqual({ kind: 'act-down', act: 1 })
    expect(nextTiming([tap('act-up'), tap('act-down'), tap('act-up', 2), tap('act-down', 2)])).toEqual({ kind: 'act-up', act: 3 })
  })

  it('calls the last act down "Curtain down" and offers nothing after it', () => {
    expect(nextTiming([tap('act-up'), tap('act-down')], 2)).toEqual({ kind: 'act-up', act: 2 })
    expect(nextTiming([tap('act-up'), tap('act-down'), tap('act-up', 2)], 2)).toEqual({ kind: 'act-down', act: 2, curtain: true })
    expect(nextTiming([tap('act-up'), tap('act-down'), tap('act-up', 2), tap('act-down', 2)], 2)).toBeNull()
  })

  it('still follows an act beyond the count, should the show grow one', () => {
    expect(nextTiming([tap('act-up'), tap('act-down'), tap('act-up', 2)], 1)).toEqual({ kind: 'act-down', act: 2 })
  })
})

describe('actsOf', () => {
  it('counts the acts of a report that ran to the end, and nothing from one that stopped', () => {
    const acts = [{ act: 1, minutes: 50 }, { act: 2, minutes: 45 }]
    expect(actsOf({ houseCount: null, acts, intervals: [], stopped: false })).toBe(2)
    expect(actsOf({ houseCount: null, acts, intervals: [], stopped: true })).toBeNull()
    expect(actsOf({ houseCount: null, acts: [], intervals: [], stopped: false })).toBeNull()
    expect(actsOf(null)).toBeNull()
  })
})
