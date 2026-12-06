// Stock set-up: where a location sits, and how an item's pack and label read.
import { computed } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { placeOf, useBarStockSetup, type AllergenAnswer, type StockSetupItem } from '../../app/composables/useBarStockSetup'
import { useStockAmounts } from '../../app/composables/useStockAmounts'

beforeEach(() => {
  stubApp(null)
  vi.stubGlobal('useDates', () => ({ language: computed(() => 'en-GB') }))
  vi.stubGlobal('useStockAmounts', useStockAmounts)
})
afterEach(() => vi.unstubAllGlobals())

const item = (over: Partial<StockSetupItem>): StockSetupItem => ({ id: 'gin', name: 'Gin', categoryId: null, baseUnit: 'ml', packSize: 6, packName: 'case', countUnitSize: 700, costMinor: null, reorderLevel: null, fullWeightG: null, emptyWeightG: null, active: true, levels: [], total: 0, low: false, ...over })
const venues = [{ id: 'theatre', name: 'Theatre', spaces: [{ id: 'foyer', name: 'Foyer' }] }]

describe('placeOf', () => {
  it('is a space, a venue, or none', () => {
    expect(placeOf({ spaceId: 'foyer', venueId: 'theatre' })).toBe('s:foyer')
    expect(placeOf({ spaceId: null, venueId: 'theatre' })).toBe('v:theatre')
    expect(placeOf({ spaceId: null, venueId: null })).toBe('none')
  })
})

describe('useBarStockSetup', () => {
  it('names a location\'s place from the venues and their spaces', () => {
    const s = useBarStockSetup(() => venues, () => null)
    expect(s.placeItems.value.map(p => p.label)).toEqual(['bar.screens.stock.no-place', 'Theatre', 'Theatre · Foyer'])
    expect(s.placeName({ id: 'bar', name: 'Bar', spaceId: 'foyer', venueId: 'theatre', active: true })).toBe('Theatre · Foyer')
  })

  it('describes an item by its pack, and by its label where allergens are recorded', () => {
    const answers: Record<string, AllergenAnswer> = {
      gin: { contains: [], mayContain: [], checked: true, checkedAt: 1 },
      ale: { contains: ['gluten'], mayContain: ['sulphites'], checked: true, checkedAt: 1 },
      nuts: { contains: [], mayContain: ['peanuts'], checked: true, checkedAt: 1 },
    }
    const s = useBarStockSetup(() => venues, () => answers)
    expect(s.describeItem(item({}))).toBe('bar.screens.stock.pack {"size":"6","unit":"bar.screens.stock.units.ml","pack":"case"} · bar.screens.product.none-listed')
    expect(s.describeItem(item({ id: 'ale' }))).toContain('bar.screens.product.contains: bar.allergen.gluten · bar.screens.product.may-contain: bar.allergen.sulphites')
    expect(s.describeItem(item({ id: 'nuts' }))).toMatch(/ · bar\.screens\.product\.may-contain: bar\.allergen\.peanuts$/)
    expect(s.describeItem(item({ id: 'cans', baseUnit: 'each', packSize: 24 }))).toBe('bar.screens.stock.pack-each {"size":"24","pack":"case"} · bar.screens.product.allergens-unchecked')
    expect(useBarStockSetup(() => [], () => null).describeItem(item({}))).not.toContain(' · ')
  })
})
