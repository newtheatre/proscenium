// The most a seller may take off a bar line (BAR-17; T-U2): the setting's share of the line, rounded
// down to the minor unit, never more than the line; 0 switches line discounts off.
import { describe, expect, it } from 'vitest'
import { discountCap } from '../../shared/discount'

describe('discountCap', () => {
  it('is the whole line at 100 per cent', () => {
    expect(discountCap(450, 100)).toBe(450)
  })

  it('is the setting\'s share of the line', () => {
    expect(discountCap(450, 50)).toBe(225)
  })

  it('rounds down to the minor unit', () => {
    expect(discountCap(333, 33)).toBe(109)
  })

  it('is nothing when discounts are switched off, or the line costs nothing', () => {
    expect(discountCap(450, 0)).toBe(0)
    expect(discountCap(0, 100)).toBe(0)
  })
})
