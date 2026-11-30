// Expires baskets whose hold has lapsed and that no purchase cleaned up on its way past, then moves
// the waiting list on (waiting-list.ts). One unit per basket or place, so one failure stops only that one.
import { createUnit, defineTask, isRefusal, log } from '#kit'
import { expireBasket, lapsedBaskets } from '../release'
import { moveWaitingList } from '../waiting-list'

export default defineTask(async () => {
  for (const orderId of await lapsedBaskets()) {
    try {
      const unit = createUnit()
      expireBasket(unit.view(), orderId)
      await unit.commit()
    }
    catch (error) {
      if (!isRefusal(error)) log.warn('box-office.sweep-failed', { orderId, error: String((error as Error)?.message ?? error) })
    }
  }
  await moveWaitingList()
})
