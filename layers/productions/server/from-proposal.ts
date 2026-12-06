// PD-50: a show the proposal said needs no performing rights does not carry the default template's rights items
// as things to do. They are made at acceptance already marked not needed, so the template skips them later.
import { all, newId, nowMs } from '#kit'
import type { UnitView } from '#kit'

/** The reason as the theatre reads it on the task; stored like any reason a person gives. */
export const NO_RIGHTS_REASON = 'new writing, per the proposal'

/** Marks a task the proposal settled, so the default template still applies on the first performance. */
export const SETTLED_BY_PROPOSAL = 'state = \'not-needed\' AND rule_source_id IS NOT NULL'

export async function rightsNotNeeded(unit: UnitView, accepted: { productionId: string, entryId: string }): Promise<number> {
  const items = await all<{ id: string, kind: string, title: string, detail: string | null, departmentTermId: string | null, ownerPositionId: string | null, sort: number }>(
    `SELECT i.id, i.kind, i.title, i.detail, i.department_term_id AS departmentTermId, i.owner_position_id AS ownerPositionId, i.sort
     FROM productions_template_items i JOIN productions_templates t ON t.id = i.template_id JOIN core_productions p ON p.kind = t.default_for_kind
     WHERE p.id = ? AND t.archived_at IS NULL AND i.closes_when = 'licence:secured'
       AND NOT EXISTS (SELECT 1 FROM productions_tasks x WHERE x.production_id = p.id AND x.template_item_id = i.id)`, accepted.productionId)
  const at = nowMs()
  for (const i of items) {
    unit.add({
      sql: `INSERT INTO productions_tasks (id, production_id, template_item_id, kind, title, detail, department_term_id, owner_position_id, closes_when, state, not_needed_reason, rule_source_id, sort, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'licence:secured', 'not-needed', ?, ?, ?, ?)`,
      params: [newId('ptsk'), accepted.productionId, i.id, i.kind, i.title, i.detail, i.departmentTermId, i.ownerPositionId, NO_RIGHTS_REASON, accepted.entryId, i.sort, at],
    })
  }
  if (items.length) unit.audit({ action: 'update', record: ['core.production', accepted.productionId], detail: { tasks: 'rights-not-needed', entryId: accepted.entryId } })
  return items.length
}
