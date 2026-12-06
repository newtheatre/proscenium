// A bar product as its set-up page reads it (S11): its sizes, their prices on each list and the
// recipes that say what selling one uses up.

export interface VariantPrice { listId: string, amountMinor: number | null, from: 'list' | 'standard' | null, next: { amountMinor: number | null, from: number } | null }
export interface Variant { id: string, name: string, barcode: string | null, mixerMeasure: boolean, active: boolean, prices: VariantPrice[] }
export interface Product { id: string, categoryId: string, name: string, ageRestricted: boolean, ageFromCategory: boolean, taxCode: string | null, active: boolean, groupIds: string[], variants: Variant[] }
export interface PriceList { id: string, name: string, standard: boolean }
export interface RecipeLine { id: string, stockItemId: string | null, choiceGroupId: string | null, quantity: number }
export interface StockItem { id: string, name: string, baseUnit: 'each' | 'ml' | 'g' }
export interface ProductGroup { id: string, name: string, source: 'options' | 'mixers', unit: StockItem['baseUnit'] | null }
export interface ProductPage { product: Product, categories: { id: string, name: string }[], groups: ProductGroup[], lists: PriceList[], canPrice: boolean, canAllergens: boolean, canStock: boolean, recipes: Record<string, RecipeLine[]>, stockItems: StockItem[] }

export const priceOf = (v: Variant, l: PriceList) => v.prices.find(p => p.listId === l.id)

/** What a size costs on a list now, and any change set for later. */
export function useBarProductPrices(amount: (minor: number) => string) {
  const { t } = useT()
  const { dateTime } = useDates()
  function shown(v: Variant, l: PriceList): string {
    const p = priceOf(v, l)
    if (!p || p.amountMinor === null) return t('bar.screens.product.not-sold')
    if (p.from === 'standard') return t('bar.screens.product.follows-standard', { amount: amount(p.amountMinor) })
    return amount(p.amountMinor)
  }
  function planned(v: Variant, l: PriceList): string | null {
    const next = priceOf(v, l)?.next
    if (!next) return null
    return next.amountMinor === null ? t('bar.screens.product.withdrawn-from', { when: dateTime(next.from) }) : t('bar.screens.product.changes-to', { amount: amount(next.amountMinor), when: dateTime(next.from) })
  }
  return { shown, planned }
}

// A recipe line is a stock item, or one of the product's choices, where the option picked supplies
// the item (a mixer choice counts servings). It reads as people say it: "25 ml of the chosen spirit".
export function useBarRecipeWords(page: () => Pick<ProductPage, 'stockItems' | 'groups' | 'recipes'> & { groupIds: string[] } | null) {
  const { t } = useT()
  const groupOf = (ref: string) => page()?.groups.find(g => g.id === ref)
  // "the chosen spirit": a choice's name in the middle of a sentence, unless it is an acronym.
  const lowered = (name: string) => /^[A-Z][a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name
  const whatItems = computed(() => [
    ...(page()?.stockItems ?? []).map(i => ({ value: `i:${i.id}`, label: i.name })),
    ...(page()?.groups ?? []).filter(g => page()!.groupIds.includes(g.id)).map(g => ({ value: `g:${g.id}`, label: t('bar.screens.product.recipe-chosen', { name: lowered(g.name) }) })),
  ])
  const whatName = (what: string) => whatItems.value.find(w => w.value === what)?.label ?? ''
  function unitOf(what: string): string {
    const [kind, ref] = [what.slice(0, 1), what.slice(2)]
    if (kind === 'i') return t(`bar.screens.stock.units.${page()?.stockItems.find(i => i.id === ref)?.baseUnit ?? 'each'}`)
    const group = groupOf(ref)
    if (group?.source === 'mixers') return t('bar.screens.product.recipe-servings')
    return group?.unit ? t(`bar.screens.stock.units.${group.unit}`) : t('bar.screens.product.recipe-measure')
  }
  function lineText(what: string, quantity: number): string {
    if (what.startsWith('g:') && groupOf(what.slice(2))?.source === 'mixers')
      return t('bar.screens.product.recipe-line-servings', { count: quantity, name: whatName(what) })
    return t('bar.screens.product.recipe-line', { amount: `${quantity} ${unitOf(what)}`, name: whatName(what) })
  }
  const whatOf = (l: RecipeLine) => l.stockItemId ? `i:${l.stockItemId}` : `g:${l.choiceGroupId}`
  function recipeText(v: Variant): string {
    const lines = page()?.recipes[v.id] ?? []
    if (!lines.length) return t('bar.screens.product.recipe-none')
    return lines.map(l => lineText(whatOf(l), l.quantity)).join(', ')
  }
  return { whatItems, whatName, unitOf, whatOf, recipeText }
}
