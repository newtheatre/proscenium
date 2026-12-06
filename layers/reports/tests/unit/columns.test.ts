// REP-33: moving a column in the builder keeps every formula pointing at the same figures; REP-12:
// switching a report's kind names what it clears before it clears it.
import { describe, expect, it } from 'vitest'
import { kindSwitchClears, moveColumn } from '../../shared/columns'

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

describe('kindSwitchClears', () => {
  const bare = { columns: [], rowsBy: null, acrossBy: null, filter: null, chart: null, shareRole: null }

  it('has nothing to ask about without columns, whatever else is set', () => {
    expect(kindSwitchClears(bare)).toEqual([])
    expect(kindSwitchClears({ ...bare, chart: 'bar', shareRole: 'role_committee' })).toEqual([])
  })

  it('names the columns and only the other parts that are set, in the builder\'s order', () => {
    expect(kindSwitchClears({ ...bare, columns })).toEqual(['columns'])
    expect(kindSwitchClears({ ...bare, columns, shareRole: 'role_committee', acrossBy: 'month' })).toEqual(['columns', 'layout', 'sharing'])
    expect(kindSwitchClears({ columns, rowsBy: 'production', acrossBy: null, filter: { key: 'venue', values: ['v1'] }, chart: 'line', shareRole: 'role_committee' })).toEqual(['columns', 'layout', 'filter', 'chart', 'sharing'])
  })
})
