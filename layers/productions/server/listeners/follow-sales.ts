// A performance went on sale (PD-17): box-office:on-sale closes on its production.
import { defineListener, first } from '#kit'
import { closeByRule } from '../rules'

export default defineListener(async (event, unit) => {
  const performanceId = event.payload.performanceId as string
  const row = await first<{ production_id: string }>('SELECT production_id FROM core_performances WHERE id = ?', performanceId)
  if (row) closeByRule(unit, row.production_id, 'box-office:on-sale', performanceId)
})
