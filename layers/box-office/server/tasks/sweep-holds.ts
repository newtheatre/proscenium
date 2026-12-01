// Expires lapsed baskets no purchase cleaned up, gives back ended staff holds, then moves the waiting
// list on (waiting-list.ts). One unit per basket or place, so one failure stops only that one.
import { createUnit, defineTask, isRefusal, log } from '#kit'
import { expireBasket, lapsedBaskets } from '../release'
import { releaseEndedHolds } from '../staff-holds'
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
  const unit = createUnit()
  releaseEndedHolds(unit.view())
  await unit.commit()
  await moveWaitingList()
})
