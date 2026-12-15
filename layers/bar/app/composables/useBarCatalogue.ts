// Products (S11): the bar's categories as the products page reads them, in till order.

export interface CatalogueVariant { id: string, name: string, mixerMeasure: boolean, active: boolean, prices: { listId: string, amountMinor: number | null }[] }
export interface CatalogueProduct { id: string, name: string, ageRestricted: boolean, active: boolean, variants: CatalogueVariant[] }
export interface CatalogueCategory { id: string, name: string, colour: string | null, parentId: string | null, ageRestricted: boolean, usualPreset: string | null, active: boolean, products: CatalogueProduct[] }
export interface CatalogueList { id: string, name: string, standard: boolean, active: boolean }
export type CatalogueSection = CatalogueCategory & { title: string }
/** A category in its window: "none" stands for no colour, no parent and no usual preset. */
export interface CategoryDraft { id: string | null, name: string, colour: string, parentId: string, ageRestricted: boolean, usualPreset: string }
export interface PresetName { id: string, builtIn: boolean, name: string | null }

export interface CatalogueFilter { query: string, uncheckedOnly: boolean, unchecked: Set<string> }

/**
 * Each top-level category followed by its sub-categories, titled with the parent's name by `subTitle`.
 * While filtering, a category shows when its name matches (with all its products) or any product does.
 */
export function catalogueSections(all: CatalogueCategory[], filter: CatalogueFilter, subTitle: (parent: string, name: string) => string): CatalogueSection[] {
  const nameOf = (id: string) => all.find(c => c.id === id)?.name ?? ''
  const sections = all.filter(c => !c.parentId || !all.some(p => p.id === c.parentId)).flatMap(top => [
    { ...top, title: top.name },
    ...all.filter(c => c.parentId === top.id).map(c => ({ ...c, title: subTitle(nameOf(top.id), c.name) })),
  ])
  const q = filter.query.trim().toLowerCase()
  if (!q && !filter.uncheckedOnly) return sections
  const matches = (name: string) => name.toLowerCase().includes(q)
  return sections.flatMap((c) => {
    const listed = filter.uncheckedOnly ? c.products.filter(p => filter.unchecked.has(p.id)) : c.products
    if (filter.uncheckedOnly && !listed.length) return []
    if (!q || matches(c.title)) return [{ ...c, products: listed }]
    const products = listed.filter(p => matches(p.name))
    return products.length ? [{ ...c, products }] : []
  })
}

/** A category as its window edits it, or a new one. */
export const categoryDraft = (c?: CatalogueCategory): CategoryDraft => c
  ? { id: c.id, name: c.name, colour: c.colour ?? 'none', parentId: c.parentId ?? 'none', ageRestricted: c.ageRestricted, usualPreset: c.usualPreset ?? 'none' }
  : { id: null, name: '', colour: 'none', parentId: 'none', ageRestricted: false, usualPreset: 'none' }

/** The category as the server takes it. */
export const categoryBody = (c: CategoryDraft) => ({ name: c.name, colour: c.colour === 'none' ? null : c.colour, parentId: c.parentId === 'none' ? null : c.parentId, ageRestricted: c.ageRestricted, usualPreset: c.usualPreset === 'none' ? null : c.usualPreset })
