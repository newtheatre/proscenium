// A task's sweep over items, each in its own unit of work, so one refusal or failure leaves the rest.
// A refusal is expected (another run got there first); anything else is logged under `failure`.
import { isRefusal } from './refusal'
import { createUnit, type UnitView } from './unit'
import { log } from './log'

/** Commits `work` for each item in a unit of its own and answers how many committed. */
export async function inOwnUnits<T>(items: readonly T[], work: (unit: UnitView, item: T) => unknown, failure: { event: string, what: string }): Promise<number> {
  let done = 0
  for (const item of items) {
    try {
      const unit = createUnit()
      await work(unit.view(), item)
      await unit.commit()
      done++
    }
    catch (error) {
      if (!isRefusal(error)) log.warn(failure.event, { what: failure.what, error: String((error as Error)?.message ?? error) })
    }
  }
  return done
}
