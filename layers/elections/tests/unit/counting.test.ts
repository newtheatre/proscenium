// Counting (test plan, counting): Scottish STV by hand-worked references to five decimal places, the
// backward tie-break, a lot stopping and resuming the count, marks with RON, and motions.
import { describe, expect, it } from 'vitest'
import { countMarks } from '../../server/counting/marks'
import { countMotion } from '../../server/counting/motion'
import { countStv } from '../../server/counting/stv'
import type { StvStage } from '../../server/counting/stv'
import { RON, withUnfilled } from '../../server/methods'
import type { CountBallot, CountContest } from '../../server/points/method'

const papers = (n: number, ...choices: string[]): CountBallot[] => Array.from({ length: n }, () => ({ choices, spoilt: false }))
const contest = (options: string[], seats: number, extra: Partial<CountContest> = {}): CountContest => ({ options, seats, excluded: [], threshold: null, ...extra })
const stagesOf = (result: { stages: unknown[] }) => result.stages as unknown as StvStage[]

describe('Scottish STV', () => {
  it('counts the textbook food election to its published stages', () => {
    const ballots = [...papers(4, 'O'), ...papers(2, 'P', 'O'), ...papers(8, 'C', 'S'), ...papers(4, 'C', 'H'), ...papers(1, 'S'), ...papers(1, 'H')]
    const result = countStv(ballots, contest(['O', 'P', 'C', 'S', 'H'], 3), [])
    expect(result.quota).toBe(600_000)
    const stages = stagesOf(result)
    expect(stages.map(s => [s.kind, s.of ?? null, s.elected])).toEqual([['first', null, ['C']], ['surplus', 'C', []], ['exclusion', 'P', ['O']], ['filled', null, ['S']]])
    expect(stages[1]!.transfers).toEqual({ S: 400_000, H: 200_000 })
    expect(result.outcome.elected).toEqual(['C', 'O', 'S'])
  })

  it('truncates a transfer value to five places and carries the loss', () => {
    const ballots = [...papers(6, 'A', 'B', 'C'), ...papers(1, 'B', 'C'), ...papers(3, 'C', 'B'), ...papers(2, 'D', 'B')]
    const result = countStv(ballots, contest(['A', 'B', 'C', 'D'], 2), [])
    const stages = stagesOf(result)
    expect(result.quota).toBe(500_000)
    expect(stages[1]).toMatchObject({ kind: 'surplus', of: 'A', transfers: { B: 99_996 }, lostToFractions: 4 })
    expect(stages[2]).toMatchObject({ kind: 'exclusion', of: 'B', totals: expect.objectContaining({ C: 499_996, D: 200_000 }) })
    expect(result.outcome.elected).toEqual(['A', 'C'])
  })

  it('transfers a surplus from transfers from the last parcel only', () => {
    const ballots = [...papers(3, 'X', 'Y'), ...papers(3, 'Y'), ...papers(3, 'W', 'X'), ...papers(2, 'V', 'X', 'Y')]
    const result = countStv(ballots, contest(['X', 'Y', 'W', 'V'], 2), [])
    const stages = stagesOf(result)
    expect(stages.map(s => [s.kind, s.of ?? null])).toEqual([['first', null], ['exclusion', 'V'], ['surplus', 'X']])
    expect(stages[2]!.transfers).toEqual({ Y: 100_000 })
    expect(result.outcome.elected).toEqual(['X', 'Y'])
  })

  it('breaks a tie for exclusion by the earliest stage at which the tied differed', () => {
    const ballots = [...papers(4, 'A'), ...papers(3, 'B'), ...papers(2, 'C', 'A'), ...papers(1, 'D', 'C')]
    const result = countStv(ballots, contest(['A', 'B', 'C', 'D'], 1), [])
    expect(result.tieNeeded).toBeUndefined()
    expect(stagesOf(result).filter(s => s.kind === 'exclusion').map(s => s.of)).toEqual(['D', 'C'])
    expect(result.outcome.elected).toEqual(['A'])
  })

  it('stops for a lot the rules cannot break, and resumes the same way from the draw', () => {
    const ballots = [...papers(3, 'A'), ...papers(2, 'B', 'A'), ...papers(2, 'C', 'B')]
    const stopped = countStv(ballots, contest(['A', 'B', 'C'], 1), [])
    expect(stopped.tieNeeded).toEqual({ stage: 2, among: ['B', 'C'], purpose: 'exclude' })
    const keepB = [{ stage: 2, among: ['B', 'C'], chosen: 'B' }]
    expect(countStv(ballots, contest(['A', 'B', 'C'], 1), keepB).outcome.elected).toEqual(['B'])
    expect(countStv(ballots, contest(['A', 'B', 'C'], 1), [{ ...keepB[0]!, chosen: 'C' }]).outcome.elected).toEqual(['A'])
    expect(JSON.stringify(countStv(ballots, contest(['A', 'B', 'C'], 1), keepB))).toBe(JSON.stringify(countStv(ballots, contest(['A', 'B', 'C'], 1), keepB)))
  })

  it('reports a seat RON wins as unfilled, and excludes a withdrawn candidate before stage 1', () => {
    const ballots = [...papers(5, RON), ...papers(2, 'A'), ...papers(3, 'W', 'A')]
    const shape = contest(['A', 'W', RON], 1, { excluded: ['W'] })
    const result = withUnfilled(countStv(ballots, shape, []), shape)
    expect(stagesOf(result)[0]!.totals).toMatchObject({ A: 500_000, W: 0, [RON]: 500_000 })
    expect(result.tieNeeded).toEqual({ stage: 2, among: ['A', RON], purpose: 'exclude' })
    const drawn = withUnfilled(countStv(ballots, shape, [{ stage: 2, among: ['A', RON], chosen: RON }]), shape)
    expect(drawn.outcome).toEqual({ elected: [RON], unfilled: 1 })
  })

  it('leaves seats unfilled when candidates run out', () => {
    const shape = contest(['A'], 2)
    expect(withUnfilled(countStv(papers(3, 'A'), shape, []), shape).outcome).toEqual({ elected: ['A'], unfilled: 1 })
  })
})

describe('marks and motions', () => {
  it('elects the most marked, drawing a lot for a tie at the last seat', () => {
    const ballots = [...papers(3, 'A', 'B'), ...papers(2, 'C'), ...papers(2, 'D')]
    const shape = contest(['A', 'B', 'C', 'D'], 3)
    expect(countMarks(ballots, shape, []).tieNeeded).toEqual({ stage: 1, among: ['C', 'D'], purpose: 'elect' })
    expect(countMarks(ballots, shape, [{ stage: 1, among: ['C', 'D'], chosen: 'D' }]).outcome.elected).toEqual(['A', 'B', 'D'])
  })

  it('carries a motion on yes over yes and no, leaving abstentions and blanks out', () => {
    const ballots = [...papers(2, 'yes'), ...papers(1, 'no'), ...papers(5, 'abstain'), ...papers(3)]
    expect(countMotion(ballots, contest([], 1, { threshold: 'two-thirds' })).outcome.carried).toBe(true)
    expect(countMotion(ballots, contest([], 1, { threshold: 'three-quarters' })).outcome.carried).toBe(false)
    expect(countMotion([...papers(1, 'yes'), ...papers(1, 'no')], contest([], 1, { threshold: 'majority' })).outcome.carried).toBe(false)
  })
})
