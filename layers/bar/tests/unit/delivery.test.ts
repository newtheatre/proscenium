// A delivery's lines: the item a line is of, and what arrives on it in the unit people count in.
import { computed } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useBarDeliveryItems, type DeliveryItem } from '../../app/composables/useBarDelivery'
import { useStockAmounts } from '../../app/composables/useStockAmounts'

afterEach(() => vi.unstubAllGlobals())

const gin: DeliveryItem = { id: 'gin', name: 'Gin', baseUnit: 'ml', packSize: 4200, packName: 'case', countUnitSize: 700, costMinor: 9000 }

describe('useBarDeliveryItems', () => {
  it('finds a line\'s item and says what arrives on it', () => {
    stubApp(null)
    vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
    vi.stubGlobal('useStockAmounts', useStockAmounts)
    const { itemOf, arriving } = useBarDeliveryItems(() => [gin])
    expect(itemOf('gin')).toBe(gin)
    expect(arriving({ stockItemId: 'gin', packs: 1, looseUnits: 700, packCostMinor: null })).toContain('"base":"4,900 bar.screens.stock.units.ml"')
    expect(arriving({ stockItemId: 'gin', packs: 0, looseUnits: 0, packCostMinor: null })).toContain('"base":"0 bar.screens.stock.units.ml"')
    expect(arriving({ stockItemId: 'gone', packs: 1, looseUnits: 0, packCostMinor: null })).toBe('')
    expect(useBarDeliveryItems(() => undefined).itemOf('gin')).toBeUndefined()
  })
})
