// A performance was scheduled, rescheduled or cancelled (PD-12, PD-13): the production's open, unpinned
// tasks follow its dates. The first time a production gains a performance with no tasks yet, its kind's
// default template applies itself, since core announces no production being made.
import { defineListener, first } from '#kit'
import { applyTemplate } from '../tasks'
import { redate } from '../task-dates'

export default defineListener(async (event, unit) => {
  const productionId = event.payload.productionId as string
  redate(unit, productionId)
  if (event.name !== 'core.performance.scheduled' || await first('SELECT 1 FROM productions_tasks WHERE production_id = ?', productionId)) return
  const template = await first<{ id: string }>(`SELECT t.id FROM productions_templates t JOIN core_productions p ON p.kind = t.default_for_kind
    WHERE p.id = ? AND t.archived_at IS NULL`, productionId)
  if (template) await applyTemplate(unit, null, productionId, template.id)
})
