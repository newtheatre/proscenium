// Puts on sale every draft whose on-sale time has come (part 4, draft to on sale), one unit each, so a
// performance still missing something from its checklist stays a draft and the others open.
import { createUnit, defineTask, isRefusal, log, nowMs } from '#kit'
import { dueDrafts, openSales } from '../setup'

export default defineTask(async () => {
  for (const performanceId of await dueDrafts(nowMs())) {
    try {
      const unit = createUnit()
      await openSales(unit.view(), performanceId)
      await unit.commit()
    }
    catch (error) {
      if (!isRefusal(error)) log.warn('box-office.open-sales-failed', { performanceId, error: String((error as Error)?.message ?? error) })
    }
  }
})
