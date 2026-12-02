import { useSetting } from '#kit'

/** Online sales open once on sale and past any on-sale time (part 4); the desk goes by the state alone. */
export const openOnline = (sales: { state: string, onSaleAt: number | null }, at: number) => sales.state === 'on_sale' && (sales.onSaleAt === null || sales.onSaleAt <= at)

/** When online sales close: the time set on the sales record, or the setting's time before curtain. */
export async function offSaleAt(sales: { offSaleAt: number | null }, startsAt: number): Promise<number> {
  return sales.offSaleAt ?? startsAt - (await useSetting('box-office.sales.close-before') as number) * 1000 // not-policy: seconds to milliseconds
}
