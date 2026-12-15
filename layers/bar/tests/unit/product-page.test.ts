// A bar product's set-up page: what a size costs on each list, and how its recipe reads.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { priceOf, useBarProductPrices, useBarRecipeWords, type PriceList, type ProductPage, type Variant } from '../../app/composables/useBarProduct'

beforeEach(() => {
  stubApp(null)
  vi.stubGlobal('useDates', () => ({ dateTime: (at: number) => `at ${at}` }))
})
afterEach(() => vi.unstubAllGlobals())

const standard: PriceList = { id: 'standard', name: 'Standard', standard: true }
const members: PriceList = { id: 'members', name: 'Members', standard: false }
const happy: PriceList = { id: 'happy', name: 'Happy hour', standard: false }
const pint: Variant = {
  id: 'pint',
  name: 'Pint',
  barcode: null,
  mixerMeasure: false,
  active: true,
  prices: [
    { listId: 'standard', amountMinor: 450, from: 'list', next: { amountMinor: 480, from: 10 } },
    { listId: 'members', amountMinor: 450, from: 'standard', next: { amountMinor: null, from: 20 } },
    { listId: 'happy', amountMinor: null, from: null, next: null },
  ],
}

describe('useBarProductPrices', () => {
  it('says the price on a list now, and any change set for later', () => {
    const { shown, planned } = useBarProductPrices(minor => `£${(minor / 100).toFixed(2)}`)
    expect(priceOf(pint, standard)?.amountMinor).toBe(450)
    expect(shown(pint, standard)).toBe('£4.50')
    expect(shown(pint, members)).toBe('bar.screens.product.follows-standard {"amount":"£4.50"}')
    expect(shown(pint, happy)).toBe('bar.screens.product.not-sold')
    expect(shown({ ...pint, prices: [] }, standard)).toBe('bar.screens.product.not-sold')
    expect(planned(pint, standard)).toBe('bar.screens.product.changes-to {"amount":"£4.80","when":"at 10"}')
    expect(planned(pint, members)).toBe('bar.screens.product.withdrawn-from {"when":"at 20"}')
    expect(planned(pint, happy)).toBeNull()
  })
})

describe('useBarRecipeWords', () => {
  const page: Pick<ProductPage, 'stockItems' | 'groups' | 'recipes'> & { groupIds: string[] } = {
    stockItems: [{ id: 'ale', name: 'Ale keg', baseUnit: 'ml' }],
    groups: [
      { id: 'spirit', name: 'Spirit', source: 'options', unit: 'ml' },
      { id: 'mixer', name: 'Mixer', source: 'mixers', unit: null },
      { id: 'syrup', name: 'BBQ syrup', source: 'options', unit: null },
      { id: 'unused', name: 'Milk', source: 'options', unit: null },
    ],
    recipes: {
      pint: [{ id: 'a', stockItemId: 'ale', choiceGroupId: null, quantity: 568 }],
      gin: [{ id: 'b', stockItemId: null, choiceGroupId: 'spirit', quantity: 25 }, { id: 'c', stockItemId: null, choiceGroupId: 'mixer', quantity: 1 }],
    },
    groupIds: ['spirit', 'mixer', 'syrup'],
  }

  it('reads a recipe as people say it', () => {
    const w = useBarRecipeWords(() => page)
    expect(w.whatItems.value.map(i => i.label)).toEqual(['Ale keg', 'bar.screens.product.recipe-chosen {"name":"spirit"}', 'bar.screens.product.recipe-chosen {"name":"mixer"}', 'bar.screens.product.recipe-chosen {"name":"BBQ syrup"}'])
    expect(w.whatName('i:none')).toBe('')
    expect(w.unitOf('i:ale')).toBe('bar.screens.stock.units.ml')
    expect(w.unitOf('i:gone')).toBe('bar.screens.stock.units.each')
    expect(w.unitOf('g:mixer')).toBe('bar.screens.product.recipe-servings')
    expect(w.unitOf('g:syrup')).toBe('bar.screens.product.recipe-measure')
    expect(w.whatOf(page.recipes.pint![0]!)).toBe('i:ale')
    expect(w.recipeText({ ...pint, id: 'pint' })).toBe('bar.screens.product.recipe-line {"amount":"568 bar.screens.stock.units.ml","name":"Ale keg"}')
    expect(w.recipeText({ ...pint, id: 'gin' })).toContain('bar.screens.product.recipe-line-servings {"count":1')
    expect(w.recipeText({ ...pint, id: 'other' })).toBe('bar.screens.product.recipe-none')
  })

  it('has nothing to offer before the page loads', () => {
    const w = useBarRecipeWords(() => null)
    expect(w.whatItems.value).toEqual([])
    expect(w.recipeText(pint)).toBe('bar.screens.product.recipe-none')
  })
})
