// The bar sales list, newest first, walks an index on when each sale was made rather than sorting
// every sale there has ever been.
import { expect, it } from 'vitest'
import { inContext, setModule } from '../../../../tests/integration/helpers'
import { plansOf, tally } from '../../../../tests/integration/queries'
import { listSales } from '../../server/refunds'

it('lists sales through the index on when they were made', async () => {
  await setModule('bar', true)
  const read = await tally(() => inContext(() => listSales({})))
  expect((await plansOf(read.tally)).some(step => step.includes('bar_sales_created'))).toBe(true)
})
