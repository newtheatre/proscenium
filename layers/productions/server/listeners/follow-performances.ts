// A performance was scheduled, rescheduled, moved or cancelled (PD-12, PD-13, PD-21): the production's open,
// unpinned tasks and royalty returns follow its dates. The first time a production gains a performance with no tasks yet, its kind's
// default template applies itself, since core announces no production being made.
import { defineListener, first } from '#kit'
import { redateReturns } from '../licences'
import { applyTemplate } from '../tasks'
import { redate } from '../task-dates'

export default defineListener(async (event, unit) => {
  const productionId = event.payload.productionId as string
  redate(unit, productionId)
  await redateReturns(unit, productionId)
  if (event.name !== 'core.performance.scheduled' || await first('SELECT 1 FROM productions_tasks WHERE production_id = ?', productionId)) return
  const template = await first<{ id: string }>(`SELECT t.id FROM productions_templates t JOIN core_productions p ON p.kind = t.default_for_kind
    WHERE p.id = ? AND t.archived_at IS NULL`, productionId)
  if (template) await applyTemplate(unit, null, productionId, template.id)
})
