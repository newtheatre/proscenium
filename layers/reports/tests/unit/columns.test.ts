// REP-33: moving a column in the builder keeps every formula pointing at the same figures.
import { describe, expect, it } from 'vitest'
import { moveColumn } from '../../shared/columns'

const columns = [
  { measure: 'bar.takings' },
  { measure: 'box-office.tickets' },
  { formula: 'C1 / C2', label: 'Takings per ticket' },
]
const keys = ['a', 'b', 'c']

describe('moveColumn', () => {
  it('moves a column and its key, renumbering the formulas that name it', () => {
    const moved = moveColumn(columns, keys, 0, 1)
    expect(moved?.keys).toEqual(['b', 'a', 'c'])
    expect(moved?.columns.map(c => c.measure ?? c.formula)).toEqual(['box-office.tickets', 'bar.takings', 'C2 / C1'])
  })

  it('renumbers a formula that moves itself, and reads a lower-case reference', () => {
    const moved = moveColumn([...columns.slice(0, 2), { formula: 'c1 + C2', label: 'Sum' }], keys, 2, 0)
    expect(moved?.columns[0]).toEqual({ formula: 'C2 + C3', label: 'Sum' })
    expect(moved?.keys).toEqual(['c', 'a', 'b'])
  })

  it('leaves a reference to no column as it was', () => {
    const moved = moveColumn([{ measure: 'x' }, { formula: 'C9 + C1', label: 'Odd' }], ['a', 'b'], 1, 0)
    expect(moved?.columns[0]?.formula).toBe('C9 + C2')
  })

  it('refuses a move off either end or onto itself', () => {
    expect(moveColumn(columns, keys, 0, -1)).toBeNull()
    expect(moveColumn(columns, keys, 2, 3)).toBeNull()
    expect(moveColumn(columns, keys, 1, 1)).toBeNull()
  })
})
