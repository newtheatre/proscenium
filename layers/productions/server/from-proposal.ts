// PD-50: a show the proposal said needs no performing rights does not carry the default template's rights items
// as things to do. They are made at acceptance already marked not needed, so the template skips them later.
import { all, newId, nowMs } from '#kit'
import type { UnitView } from '#kit'

/** The reason as the theatre reads it on the task; stored like any reason a person gives. */
export const NO_RIGHTS_REASON = 'new writing, per the proposal'

// The production's kind's default template, from a statement on `productions_tasks` or with the production bound.
const DEFAULT_RIGHTS_ITEMS = (production: string) => `SELECT i.id FROM productions_template_items i JOIN productions_templates t ON t.id = i.template_id JOIN core_productions p ON p.kind = t.default_for_kind
  WHERE p.id = ${production} AND t.archived_at IS NULL AND i.closes_when = 'licence:secured'`

/**
 * A task the proposal settled, or made from one of the default template's rights items: it is not a task the production
 * has yet, so the template still applies on the first performance after a lead reopens it.
 */
export const NOT_YET_A_TASK = `(state = 'not-needed' AND rule_source_id IS NOT NULL)
  OR (template_item_id IS NOT NULL AND template_item_id IN (${DEFAULT_RIGHTS_ITEMS('productions_tasks.production_id')}))`

export async function rightsNotNeeded(unit: UnitView, accepted: { productionId: string, entryId: string }): Promise<number> {
  const items = await all<{ id: string }>(`${DEFAULT_RIGHTS_ITEMS('?')}
    AND NOT EXISTS (SELECT 1 FROM productions_tasks x WHERE x.production_id = p.id AND x.template_item_id = i.id)`, accepted.productionId)
  if (!items.length) return 0
  const made = JSON.stringify(items.map(i => ({ id: newId('ptsk'), item: i.id })))
  const at = nowMs()
  // One statement for the set; the guard is on it, so a second acceptance in the same batch or racing it adds nothing.
  unit.add({
    sql: `INSERT INTO productions_tasks (id, production_id, template_item_id, kind, title, detail, department_term_id, owner_position_id, closes_when, state, not_needed_reason, rule_source_id, sort, created_at)
          SELECT json_extract(j.value, '$.id'), ?1, i.id, i.kind, i.title, i.detail, i.department_term_id, i.owner_position_id, 'licence:secured', 'not-needed', ?2, ?3, i.sort, ?4
            FROM json_each(?5) j JOIN productions_template_items i ON i.id = json_extract(j.value, '$.item')
           WHERE NOT EXISTS (SELECT 1 FROM productions_tasks x WHERE x.production_id = ?1 AND x.template_item_id = i.id)`,
    params: [accepted.productionId, NO_RIGHTS_REASON, accepted.entryId, at, made],
  })
  unit.audit({ action: 'update', record: ['core.production', accepted.productionId], detail: { tasks: 'rights-not-needed', entryId: accepted.entryId } })
  return items.length
}
