// Stock levels (S7): each item's level at each location, and how it is said.

export interface StockLevelItem {
  id: string
  name: string
  baseUnit: StockUnit
  countUnitSize: number
  packSize: number
  packName: string
  reorderLevel: number | null
  levels: { locationId: string, quantity: number }[]
  total: number
  low: boolean
}
export interface StockMovement { id: string, stockItemId: string, locationId: string, kind: string, quantity: number, reason: string | null, by: string | null, at: number }
export interface StockPlace { id: string, name: string }
// Writing off or moving one item: the amount is typed in its count unit, its packs or its base unit.
export interface StockAct { kind: 'waste' | 'move', item: StockLevelItem, locationId: string, toLocationId: string, reasonId: string, quantity: number | null, unit: EntryUnit['value'] }

// Null where the location has never held the item: shown as a dash, not as nought.
export const levelAt = (i: StockLevelItem, locationId: string) => i.levels.find(l => l.locationId === locationId)?.quantity ?? null
export const isMissing = (i: StockLevelItem) => i.levels.some(l => l.quantity < 0)

/** "1.5 bottles (1,050 ml)"; a can is counted as itself. Below nought it says so in words, and so does never held. */
export function useBarStockLevelWords() {
  const { t } = useT()
  const { amount: stockAmount } = useStockAmounts()
  function amount(i: StockLevelItem, quantity: number | null): string {
    if (quantity === null) return t('bar.screens.stock-levels.none')
    const text = stockAmount(i, Math.abs(quantity))
    return quantity < 0 ? t('bar.screens.stock-levels.below-zero', { amount: text }) : text
  }
  return { amount }
}
