// A delivery's lines (S9): an item each, with packs, loose units and the pack cost if it changed.

export interface DeliveryItem { id: string, name: string, baseUnit: StockUnit, packSize: number, packName: string, countUnitSize: number, costMinor: number | null }
export interface DeliveryLine { stockItemId: string, packs: number, looseUnits: number, packCostMinor: number | null }

/** The item a line is of, and what arrives on it, in the unit people count in. */
export function useBarDeliveryItems(items: () => DeliveryItem[] | undefined) {
  const { amount } = useStockAmounts()
  const itemOf = (itemId: string) => items()?.find(i => i.id === itemId)
  function arriving(line: DeliveryLine): string {
    const item = itemOf(line.stockItemId)
    if (!item) return ''
    return amount(item, (line.packs || 0) * item.packSize + (line.looseUnits || 0))
  }
  return { itemOf, arriving }
}
