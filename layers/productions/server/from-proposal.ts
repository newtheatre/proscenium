// PD-50 and rule 87 (PD-21): what an accepted entry's proposal said about the rights. The licence it implies is made
// at acceptance, and a show needing none does not carry the default template's rights items as things to do.
import { all, first, newId, nowMs, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { RIGHTS_LIMITS } from '../shared/rights'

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

/** The licence each answer makes; unknown makes none, and the readiness line asks. */
const FROM_RIGHTS: Record<string, { state: string, reason: string | null }> = {
  'needed': { state: 'to-apply', reason: null },
  'none-needed': { state: 'not-needed', reason: 'original-work' },
  'held-by-company': { state: 'held-by-company', reason: null },
}

/** Rule 87: one licence titled after the production, if it has none. Held-by-company only on a visiting or hire production, as on Add. */
export async function licenceFromEntry(unit: UnitView, accepted: { productionId: string, entryId: string, rightsStatus: string }): Promise<void> {
  const made = FROM_RIGHTS[accepted.rightsStatus]
  const production = made && await first<{ kind: string, licensed: number }>(
    'SELECT kind, EXISTS (SELECT 1 FROM productions_licences WHERE production_id = p.id) AS licensed FROM core_productions p WHERE id = ?', accepted.productionId)
  if (!made || !production || production.licensed) return
  if (made.state === 'held-by-company' && !['visiting', 'hire'].includes(production.kind)) return
  const id = newId('plic')
  const at = nowMs()
  // Guarded on the statement too, so acceptance heard twice in one batch adds one.
  unit.add({
    sql: `INSERT INTO productions_licences (id, production_id, work_title, kind, state, not_needed_reason, currency, sort, created_at, updated_at)
          SELECT ?1, p.id, substr(p.title, 1, ?7), 'performance', ?2, ?3, ?4, 1, ?5, ?5 FROM core_productions p
           WHERE p.id = ?6 AND NOT EXISTS (SELECT 1 FROM productions_licences x WHERE x.production_id = p.id)`,
    params: [id, made.state, made.reason, await useSetting('core.locale.currency') as string, at, accepted.productionId, RIGHTS_LIMITS.workTitle],
  })
  unit.audit({ action: 'create', record: ['productions.licence', id], detail: { state: made.state, entryId: accepted.entryId } })
  unit.announce('productions.licence.state-changed', { licenceId: id, productionId: accepted.productionId, state: made.state })
}
