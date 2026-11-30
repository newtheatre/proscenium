// The bar's figure on the Front of house section of Tonight: what its openings for the performance
// took, less refunds. The shape is front-of-house.tonight-figure's contract.
import { useSetting } from '#kit'
import { takingsByOutlet } from '../../takings'

export default {
  label: 'bar.figures.takings',
  ability: 'bar.sale.view',
  order: 70, // not-policy: its place among the other modules' parts
  async read(performanceId: string) {
    const outlets = await takingsByOutlet({ performance: performanceId })
    const currency = outlets[0]?.currency ?? await useSetting('core.locale.currency') as string
    return { value: outlets.reduce((sum, o) => sum + o.amountMinor, 0), state: 'ok' as const, unit: currency, to: '/console/bar/sales' }
  },
}
