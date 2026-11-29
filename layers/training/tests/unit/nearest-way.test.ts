// M13's main action follows the nearest way to a competency (R5): the most of it already held.
import { describe, expect, it } from 'vitest'
import { nearestWay } from '../../app/utils/nearest-way'

const way = (id: string, ...held: boolean[]) => ({ id, items: held.map(h => ({ held: h })) })

describe('nearestWay', () => {
  it('takes the way with the largest share already held', () => {
    expect(nearestWay([way('a', false, false), way('b', true, false), way('c', true, false, false)])?.id).toBe('b')
  })
  it('keeps the earlier way on a tie, and answers nothing for no ways', () => {
    expect(nearestWay([way('a', false), way('b', false, false)])?.id).toBe('a')
    expect(nearestWay([])).toBeUndefined()
  })
})
