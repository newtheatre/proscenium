// Every five minutes: clears the low mark of items that are back, then announces each item newly below
// its reorder level in a unit of its own, so a crossing another run claimed is passed over.
import { defineTask, inOwnUnits } from '#kit'
import { announceLow, clearRecovered, newlyLow } from '../low-stock'

export default defineTask(async (unit) => {
  clearRecovered(unit)
  await inOwnUnits(await newlyLow(), announceLow, { event: 'bar.watch-stock.failed', what: 'a low-stock announcement' })
})
