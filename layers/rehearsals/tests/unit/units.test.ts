// Pasting a breakdown (RH-08, screen P3): lines become units, a line ending in a colon names a group.
import { describe, expect, it } from 'vitest'
import { parseUnitLines } from '../../shared/units'

describe('pasted units', () => {
  it('splits each line into a label and a name at the first space, grouping under a heading line', () => {
    expect(parseUnitLines('Act 1:\n1.1 Elsinore battlements\n\n1.2  A room of state\nAct 2:\n2.1')).toEqual([
      { label: '1.1', name: 'Elsinore battlements', groupLabel: 'Act 1' },
      { label: '1.2', name: 'A room of state', groupLabel: 'Act 1' },
      { label: '2.1', name: null, groupLabel: 'Act 2' },
    ])
  })
  it('splits at a tab when the line has one, so a label may hold spaces', () => {
    expect(parseUnitLines('Act 2 sc 1\tThe ballroom\r\nNo. 7\tDefying Gravity')).toEqual([
      { label: 'Act 2 sc 1', name: 'The ballroom', groupLabel: null },
      { label: 'No. 7', name: 'Defying Gravity', groupLabel: null },
    ])
  })
  it('cuts a label or name longer than the table holds', () => {
    const [unit] = parseUnitLines(`${'x'.repeat(50)} ${'y'.repeat(130)}`)
    expect(unit!.label).toHaveLength(40)
    expect(unit!.name).toHaveLength(120)
  })
})
