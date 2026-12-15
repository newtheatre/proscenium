// A quantity refund gives back its share of what the line took, discount included (cross-module
// ruling R7); shares are cumulative, so the last units refunded take whatever is left.
import { describe, expect, it } from 'vitest'
import { quantityRefundMinor } from '../../shared/refund-share'

describe('quantityRefundMinor', () => {
  it('is the unit price on an undiscounted line', () => {
    expect(quantityRefundMinor({ quantity: 2, amountMinor: 1000, reversedQuantity: 0, reversedMinor: 0 }, 1)).toBe(500)
  })

  it('shares a line discount over the units', () => {
    expect(quantityRefundMinor({ quantity: 2, amountMinor: 800, reversedQuantity: 0, reversedMinor: 0 }, 1)).toBe(400)
    expect(quantityRefundMinor({ quantity: 2, amountMinor: 800, reversedQuantity: 1, reversedMinor: 400 }, 1)).toBe(400)
  })

  it('gives the last units the remainder, so the shares add up to the line', () => {
    const line = { quantity: 3, amountMinor: 1000 }
    const given = [0, 333, 667]
    const shares = [0, 1, 2].map(reversedQuantity => quantityRefundMinor({ ...line, reversedQuantity, reversedMinor: given[reversedQuantity]! }, 1))
    expect(shares).toEqual([333, 334, 333])
    expect(shares.reduce((a, b) => a + b, 0)).toBe(1000)
  })

  it('takes no more than is left on the line after goodwill, so its last unit can still be refunded (ruling 3)', () => {
    // Two pints at £5.00, £3.00 given back as goodwill, then one pint refunded at £5.00: the second takes the £2.00 left.
    expect(quantityRefundMinor({ quantity: 2, amountMinor: 1000, reversedQuantity: 0, reversedMinor: 300 }, 1)).toBe(500)
    expect(quantityRefundMinor({ quantity: 2, amountMinor: 1000, reversedQuantity: 1, reversedMinor: 800 }, 1)).toBe(200)
  })
})
