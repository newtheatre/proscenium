// The bar's products page: categories in till order, the search and the unchecked filter, and a
// category as its window edits it.
import { describe, expect, it } from 'vitest'
import { catalogueSections, categoryBody, categoryDraft, type CatalogueCategory, type CatalogueProduct } from '../../app/composables/useBarCatalogue'

const product = (id: string, name: string): CatalogueProduct => ({ id, name, ageRestricted: false, active: true, variants: [] })
const category = (over: Partial<CatalogueCategory>): CatalogueCategory => ({ id: 'drinks', name: 'Drinks', colour: null, parentId: null, ageRestricted: false, usualPreset: null, active: true, products: [], ...over })
const all = [
  category({ products: [product('cola', 'Cola')] }),
  category({ id: 'snacks', name: 'Snacks', products: [product('crisps', 'Crisps'), product('nuts', 'Peanuts')] }),
  category({ id: 'spirits', name: 'Spirits', parentId: 'drinks', products: [product('gin', 'Gin')] }),
  category({ id: 'orphan', name: 'Orphan', parentId: 'gone' }),
]
const subTitle = (parent: string, name: string) => `${parent} › ${name}`
const none = { query: '', uncheckedOnly: false, unchecked: new Set<string>() }

describe('catalogueSections', () => {
  it('lists each top-level category followed by its sub-categories', () => {
    expect(catalogueSections(all, none, subTitle).map(s => s.title)).toEqual(['Drinks', 'Drinks › Spirits', 'Snacks', 'Orphan'])
  })

  it('finds a category by name with all its products, or a product by name', () => {
    expect(catalogueSections(all, { ...none, query: ' SNACK ' }, subTitle).map(s => [s.title, s.products.length])).toEqual([['Snacks', 2]])
    expect(catalogueSections(all, { ...none, query: 'pea' }, subTitle).map(s => [s.title, s.products.map(p => p.name)])).toEqual([['Snacks', ['Peanuts']]])
    expect(catalogueSections(all, { ...none, query: 'nothing' }, subTitle)).toEqual([])
  })

  it('shows only products with a size whose labels are not checked', () => {
    const unchecked = { ...none, uncheckedOnly: true, unchecked: new Set(['gin', 'nuts']) }
    expect(catalogueSections(all, unchecked, subTitle).map(s => [s.title, s.products.map(p => p.id)])).toEqual([['Drinks › Spirits', ['gin']], ['Snacks', ['nuts']]])
    expect(catalogueSections(all, { ...unchecked, query: 'gin' }, subTitle).map(s => s.title)).toEqual(['Drinks › Spirits'])
  })
})

describe('categoryDraft and categoryBody', () => {
  it('stands "none" for what is unset, and sends it as nothing', () => {
    const draft = categoryDraft()
    expect(draft).toEqual({ id: null, name: '', colour: 'none', parentId: 'none', ageRestricted: false, usualPreset: 'none' })
    expect(categoryBody(draft)).toEqual({ name: '', colour: null, parentId: null, ageRestricted: false, usualPreset: null })
    const spirits = categoryDraft(category({ id: 'spirits', parentId: 'drinks', colour: 'info', usualPreset: 'builtin:spirit', ageRestricted: true }))
    expect(categoryBody(spirits)).toEqual({ name: 'Drinks', colour: 'info', parentId: 'drinks', ageRestricted: true, usualPreset: 'builtin:spirit' })
  })
})
