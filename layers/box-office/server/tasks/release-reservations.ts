// Releases reservations nobody has paid for once their release time has come (R-6), skipping any
// marked to keep; an order being paid for is not reserved and so is not found. One unit per order.
// The seats released are then offered to the waiting list of each performance they were for.
import { all, createUnit, defineTask, isRefusal, log } from '#kit'
import { dueReservations, releaseReservation } from '../release'
import { moveWaitingList } from '../waiting-list'

export default defineTask(async () => {
  const released: string[] = []
  for (const orderId of await dueReservations()) {
    try {
      const unit = createUnit()
      await releaseReservation(unit.view(), orderId, 'task')
      await unit.commit()
      released.push(orderId)
    }
    catch (error) {
      if (!isRefusal(error)) log.warn('box-office.release-failed', { orderId, error: String((error as Error)?.message ?? error) })
    }
  }
  if (!released.length) return
  const performances = await all<{ performance_id: string }>("SELECT DISTINCT performance_id FROM box_office_order_lines WHERE kind = 'ticket' AND order_id IN (SELECT value FROM json_each(?))", JSON.stringify(released))
  await moveWaitingList(performances.map(p => p.performance_id))
})
