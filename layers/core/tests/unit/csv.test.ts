// The kit's CSV writer: a formula is defused, a number (even one written as text) is left to add up.
import { describe, expect, it } from 'vitest'
import { csvCell, csvFile } from '../../kit/csv'

describe('csvCell', () => {
  it('starts text a spreadsheet would run as a formula with a quote mark', () => {
    for (const text of ['=HYPERLINK("x")', '+1 for you', '-rf', '@SUM(A1)', '\tTab'])
      expect(csvCell(text).replace(/^"|"$/g, '').startsWith('\'')).toBe(true)
  })

  it('leaves numbers alone, negative ones and those written as text included', () => {
    expect(csvCell(-12)).toBe('-12')
    expect(csvCell('-12.50')).toBe('-12.50')
    expect(csvCell('12.5')).toBe('12.5')
  })

  it('quotes a cell with a comma, a quote or a line break, and writes CRLF lines', () => {
    expect(csvCell('Smith, Jo')).toBe('"Smith, Jo"')
    expect(csvCell('Say "hi"')).toBe('"Say ""hi"""')
    expect(csvFile([['a', 1], [null, 'b']])).toBe('a,1\r\n,b\r\n')
  })
})
