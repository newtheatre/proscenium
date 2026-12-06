// The bar till's menu as the panel works with it: what a size costs with what is picked on it, and the
// outlet's products as tiles (BarTillPanel). Every function reads the menu the panel last loaded.
import type { SellerVerdict } from '../components/BarSellerNotice.vue'

// The choice fields (`groupIds`, `baseMinor` and the menu's `groups`) are absent from a
// server without choices, and then every product is as it was: sizes only.
export interface Item { variantId: string, productId: string, product: string, variant: string, ageRestricted: boolean, amountMinor: number, groupIds?: string[], baseMinor?: number, allergens?: Allergens }
/** What is recorded of the 14 allergens; absent while the theatre has allergens switched off. */
export interface Allergens { contains: string[], mayContain: string[], checked: boolean, dependsOnChoice?: boolean }
export interface Option { key: string, label: string, deltaMinor: number, ageRestricted: boolean, allergens?: Allergens }
export interface Group { id: string, name: string, source: 'options' | 'mixers', required: boolean, maxPicks: number, defaultKey: string | null, options: Option[] }
export interface Choice { groupId: string, key: string }
export interface Discount { amountMinor: number, reasonTermId: string }
/** One line of the basket: a size, what was picked on it, and how many. */
export interface Entry { key: string, item: Item, picks: Choice[], quantity: number, unitMinor: number, restricted: boolean, discount?: Discount }
export interface Category { id: string, name: string, colour: string | null, parentId?: string | null, items: Item[] }
// `idTypes` and `refusalScope` arrive with the server's support for them; without them the prompt
// asks only whether ID was checked, and a refusal says nothing of its scope.
// `priceListStandard`, `priceListRestricted` and `priceListAllowed` say which list the till sells from
// and whether this seller may; `ageCheck.minimumAge` is the legal age, where the server sends it.
export interface Menu { outletId: string, outlet: string, priceListId: string, priceList: string, priceListStandard?: boolean, priceListRestricted?: boolean, priceListAllowed?: boolean, tillLayout?: 'chips' | 'folders' | 'rail', favourites?: string[], allergenStatement?: string | null, categories: Category[], groups?: Group[], stock?: Record<string, 'low' | 'out'>, ageCheck: { enabled: boolean, challengeAge: number, minimumAge?: number, description: boolean, idTypes?: string[], refusalScope?: boolean }, seller?: SellerVerdict, sellerUnderEighteen?: boolean, discount?: { allowed: boolean, maxPercent: number } }
/** A product as one tile: its sizes, cheapest first as the server lists them. */
export interface Tile { key: string, productId: string, name: string, items: Item[], ageRestricted: boolean, fromMinor: number, choices: boolean, colour: string | null }
export interface Section { id: string, heading: string | null, colour: string | null, tiles: Tile[] }

/** What a size costs and is called, with what is picked on it. */
function useBarTillPricing(menu: Ref<Menu | null>) {
  const groups = computed(() => new Map((menu.value?.groups ?? []).map(g => [g.id, g])))
  const groupsOf = (i: Item) => (i.groupIds ?? []).flatMap(id => groups.value.get(id) ?? [])
  const picked = (picks: Choice[]) => picks.flatMap(p => groups.value.get(p.groupId)?.options.find(o => o.key === p.key) ?? [])
  const keyOf = (i: Item, picks: Choice[]) => [i.variantId, ...picks.map(p => `${p.groupId}:${p.key}`).sort()].join('|')
  // The price of one, worked out as the server does: the size's price and what is picked on it.
  // Promotions are the till's, shown at the foot of its receipt.
  const unitOf = (i: Item, picks: Choice[]) => i.amountMinor + picked(picks).reduce((sum, o) => sum + o.deltaMinor, 0)
  const needsAge = (i: Item, picks: Choice[]) => i.ageRestricted || picked(picks).some(o => o.ageRestricted)
  const label = (i: Item) => i.variant === 'Each' ? i.product : `${i.product}, ${i.variant}`
  const detailOf = (e: Pick<Entry, 'item' | 'picks'>) => [e.item.variant === 'Each' ? null : e.item.variant, ...picked(e.picks).map(o => o.label)].filter(Boolean).join(' · ')
  const entryOf = (item: Item, picks: Choice[], quantity: number, discount?: Discount): Entry => ({ key: keyOf(item, picks), item, picks, quantity, unitMinor: unitOf(item, picks), restricted: needsAge(item, picks), discount })
  return { groupsOf, keyOf, unitOf, label, detailOf, entryOf }
}

// One tile a product, with its sizes; a product sold one way with nothing to choose is added by its
// tile. A category may hold one level of sub-categories.
export function useBarTillCatalogue(menu: Ref<Menu | null>) {
  const pricing = useBarTillPricing(menu)
  const { groupsOf, label } = pricing
  const cats = computed(() => menu.value?.categories ?? [])
  const itemsById = () => new Map(cats.value.flatMap(c => c.items.map(i => [i.variantId, i] as const)))
  const colourOf = (c: Category) => c.colour ?? cats.value.find(p => p.id === c.parentId)?.colour ?? null
  const tileOf = (key: string, name: string, c: Category): Tile => ({ key, productId: '', name, items: [], ageRestricted: false, fromMinor: Infinity, choices: false, colour: colourOf(c) })
  function grow(tile: Tile, i: Item) {
    tile.productId = i.productId
    tile.items.push(i)
    tile.ageRestricted ||= i.ageRestricted || groupsOf(i).some(g => g.options.some(o => o.ageRestricted))
    tile.fromMinor = Math.min(tile.fromMinor, i.amountMinor)
    tile.choices ||= groupsOf(i).length > 0
  }
  function tiles(c: Category): Tile[] {
    const byProduct = new Map<string, Tile>()
    for (const i of c.items) {
      const tile = byProduct.get(i.productId) ?? tileOf(i.productId, i.product, c)
      grow(tile, i)
      byProduct.set(i.productId, tile)
    }
    return [...byProduct.values()]
  }
  const subsOf = (c: Category) => cats.value.filter(s => s.parentId === c.id && s.items.length)
  const isTop = (c: Category) => !c.parentId || !cats.value.some(p => p.id === c.parentId)
  const tops = computed(() => cats.value.filter(c => isTop(c) && (c.items.length || subsOf(c).length)))
  const productsIn = (c: Category) => tiles(c).length + subsOf(c).reduce((n, s) => n + tiles(s).length, 0)
  /** A category as sections: its own tiles, then each sub-category under "Category › Sub". */
  function sectionsOf(c: Category, headed: boolean): Section[] {
    return [
      ...(c.items.length ? [{ id: c.id, heading: headed ? c.name : null, colour: colourOf(c), tiles: tiles(c) }] : []),
      ...subsOf(c).map(s => ({ id: s.id, heading: `${c.name} › ${s.name}`, colour: colourOf(s), tiles: tiles(s) })),
    ]
  }
  // The sizes pinned to the front of this outlet's till, each a tile of its own.
  const favourites = computed<Tile[]>(() => (menu.value?.favourites ?? []).flatMap((variantId) => {
    for (const c of cats.value) {
      const item = c.items.find(i => i.variantId === variantId)
      if (!item) continue
      const tile = tileOf(`favourite:${variantId}`, label(item), c)
      grow(tile, item)
      return [tile]
    }
    return []
  }))
  return { ...pricing, cats, itemsById, colourOf, tiles, subsOf, tops, productsIn, sectionsOf, favourites }
}

export type BarTillCatalogue = ReturnType<typeof useBarTillCatalogue>
