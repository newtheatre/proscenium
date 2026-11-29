// When a task falls due (part 3, "Date" and "Redate"): its anchor's show day plus the item's offset. First
// and last performance count scheduled and completed performances only; none yet leaves the task undated.
import { first } from '#kit'
import type { UnitView } from '#kit'

export interface Anchors { created: string, first: string | null, last: string | null }

const COUNTED = '(\'scheduled\', \'completed\')'

export async function anchorsOf(productionId: string, created: string): Promise<Anchors> {
  const row = await first<{ first: string | null, last: string | null }>(`SELECT min(operating_day) AS first, max(operating_day) AS last FROM core_performances WHERE production_id = ? AND state IN ${COUNTED}`, productionId)
  return { created, first: row?.first ?? null, last: row?.last ?? null }
}

/** A theatre-local date moved by whole days; days are counted on the calendar, so a clock change never shifts one. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10) // not-policy: an ISO date's length
}

export function dueOn(anchor: string, offsetDays: number, anchors: Anchors): string | null {
  const from = anchor === 'first-performance' ? anchors.first : anchor === 'last-performance' ? anchors.last : anchors.created
  return from ? addDays(from, offsetDays) : null
}

/** PD-13: every open, unpinned task of the production made from a performance-anchored item, in one statement. */
export function redate(unit: UnitView, productionId: string): void {
  const day = (fn: 'min' | 'max') => `(SELECT ${fn}(p.operating_day) FROM core_performances p WHERE p.production_id = productions_tasks.production_id AND p.state IN ${COUNTED})`
  unit.add({
    sql: `UPDATE productions_tasks SET due_on = (
            SELECT date(CASE i.anchor WHEN 'first-performance' THEN ${day('min')} ELSE ${day('max')} END, printf('%+d days', i.offset_days))
            FROM productions_template_items i WHERE i.id = productions_tasks.template_item_id)
          WHERE production_id = ? AND state = 'open' AND due_pinned = 0
            AND template_item_id IN (SELECT id FROM productions_template_items WHERE anchor <> 'created')`,
    params: [productionId],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { tasks: 'redated' } })
}
