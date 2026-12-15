// Stock levels: an item's level at a location, and how an amount is said, below nought or never held.
import { computed } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { isMissing, levelAt, useBarStockLevelWords, type StockLevelItem } from '../../app/composables/useBarStockLevels'
import { useStockAmounts } from '../../app/composables/useStockAmounts'

afterEach(() => vi.unstubAllGlobals())

const gin: StockLevelItem = { id: 'gin', name: 'Gin', baseUnit: 'ml', countUnitSize: 700, packSize: 6, packName: 'case', reorderLevel: null, levels: [{ locationId: 'bar', quantity: 1050 }, { locationId: 'cellar', quantity: -700 }], total: 350, low: false }

describe('levelAt and isMissing', () => {
  it('reads a level, null where the location never held the item, and says when one is below nought', () => {
    expect(levelAt(gin, 'bar')).toBe(1050)
    expect(levelAt(gin, 'kiosk')).toBeNull()
    expect(isMissing(gin)).toBe(true)
    expect(isMissing({ ...gin, levels: [] })).toBe(false)
  })
})

describe('useBarStockLevelWords', () => {
  it('says an amount in the count unit, below nought in words, and never held as a dash', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
    vi.stubGlobal('useStockAmounts', useStockAmounts)
    const { amount } = useBarStockLevelWords()
    expect(amount(gin, null)).toBe('bar.screens.stock-levels.none')
    expect(amount(gin, 1050)).toContain('"base":"1,050 bar.screens.stock.units.ml"')
    expect(amount(gin, -700)).toMatch(/^bar\.screens\.stock-levels\.below-zero /)
  })
})
