// Stock set-up (Admin › Bar › Stock): the things that are counted and the locations that hold them,
// as the page and its windows read them.

export interface StockSetupItem {
  id: string
  name: string
  categoryId: string | null
  baseUnit: StockUnit
  packSize: number
  packName: string
  countUnitSize: number
  costMinor: number | null
  reorderLevel: number | null
  fullWeightG: number | null
  emptyWeightG: number | null
  active: boolean
  levels: { locationId: string, quantity: number }[]
  total: number
  low: boolean
}
export interface StockLocation { id: string, name: string, spaceId: string | null, venueId: string | null, active: boolean }
export interface StockVenue { id: string, name: string, spaces: { id: string, name: string }[] }
export type AllergenAnswer = { contains: string[], mayContain: string[], checked: boolean, checkedAt: number | null }

/** Where a location sits, as the place picker's value: a space, a venue, or none. */
export const placeOf = (l: Pick<StockLocation, 'spaceId' | 'venueId'>) => l.spaceId ? `s:${l.spaceId}` : l.venueId ? `v:${l.venueId}` : 'none'

export function useBarStockSetup(venues: () => StockVenue[], allergens: () => Record<string, AllergenAnswer> | null) {
  const { t } = useT()
  const { number } = useStockAmounts()
  // A location sits at a venue, or in one of its spaces.
  const placeItems = computed(() => [
    { value: 'none', label: t('bar.screens.stock.no-place') },
    ...venues().flatMap(v => [{ value: `v:${v.id}`, label: v.name }, ...v.spaces.map(s => ({ value: `s:${s.id}`, label: `${v.name} · ${s.name}` }))]),
  ])
  const placeName = (l: StockLocation) => placeItems.value.find(p => p.value === placeOf(l))?.label
  const named = (keys: string[]) => keys.map(k => t(`bar.allergen.${k}`)).join(', ')
  // What the label says, for someone who records allergens: products made from the item answer with it.
  function allergenText(i: StockSetupItem): string | null {
    const all = allergens()
    if (!all) return null
    const a = all[i.id]
    if (!a?.checked) return t('bar.screens.product.allergens-unchecked')
    if (!a.contains.length && !a.mayContain.length) return t('bar.screens.product.none-listed')
    return [a.contains.length ? `${t('bar.screens.product.contains')}: ${named(a.contains)}` : null, a.mayContain.length ? `${t('bar.screens.product.may-contain')}: ${named(a.mayContain)}` : null].filter(Boolean).join(' · ')
  }
  // Levels by location are the console's Stock screen; set-up shows the pack and the label.
  function describeItem(i: StockSetupItem): string {
    const pack = i.baseUnit === 'each'
      ? t('bar.screens.stock.pack-each', { size: number(i.packSize, 0), pack: i.packName })
      : t('bar.screens.stock.pack', { size: number(i.packSize, 0), unit: t(`bar.screens.stock.units.${i.baseUnit}`), pack: i.packName })
    return [pack, allergenText(i)].filter(Boolean).join(' · ')
  }
  return { placeItems, placeName, describeItem }
}
