// "Closes when" (part 3, PD-16 to PD-18): a reference names something another module (or this one) knows,
// and a task or milestone carrying it closes itself when that becomes true, and reopens only what it closed.
import { all, first, isEnabled, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { isSecured } from '../shared/rights'

interface Pattern { test: RegExp, module: string }

const PATTERNS: Pattern[] = [
  { test: /^licence:(?:secured|return-sent)$/, module: 'productions' },
  { test: /^reports:all-submitted$/, module: 'productions' },
  { test: /^team:ppos_\w+$/, module: 'productions' },
  { test: /^core:(?:published|poster)$/, module: 'core' },
  { test: /^box-office:on-sale$/, module: 'box-office' },
  { test: /^document:[a-z\d.-]+$/, module: 'governance' },
  { test: /^call:[a-z\d-]+$/, module: 'rehearsals' },
]

const BAD = (ref: string) => refuse('productions.rule.unknown', `"${ref}" is not something a task can close on.`, { status: 422, fields: { closesWhen: 'Choose one from the list.' } })

/** Checked when a template item or task is saved: a known reference, and for a position, a live one. */
export async function validateRule(ref: string | null | undefined): Promise<void> {
  if (!ref) return
  if (!PATTERNS.some(p => p.test.test(ref))) BAD(ref)
  if (ref.startsWith('team:') && !await first('SELECT 1 FROM productions_positions WHERE id = ? AND archived_at IS NULL', ref.slice('team:'.length))) BAD(ref)
}

/** The module a reference waits on; off (or not installed), it is shown as not available and closes nothing. */
export const ruleModule = (ref: string) => PATTERNS.find(p => p.test.test(ref))?.module ?? null

export async function ruleAvailable(ref: string): Promise<boolean> {
  const module = ruleModule(ref)
  return module === 'productions' || module === 'core' || (module !== null && await isEnabled(module))
}

/** Whether a reference holds now, for those this module can judge from stored state; null when it cannot. */
export async function ruleHoldsNow(productionId: string, ref: string): Promise<{ holds: boolean, sourceId: string | null } | null> {
  const yes = (row: { id: string } | null | undefined) => ({ holds: !!row, sourceId: row?.id ?? null })
  if (ref.startsWith('team:'))
    return yes(await first<{ id: string }>('SELECT id FROM productions_team_members WHERE production_id = ? AND position_id = ? AND left_on IS NULL', productionId, ref.slice('team:'.length)))
  if (ref === 'core:published') return yes(await first<{ id: string }>('SELECT id FROM core_productions WHERE id = ? AND state = \'published\'', productionId))
  if (ref === 'core:poster')
    return yes(await first<{ id: string }>('SELECT id FROM core_files WHERE owner_type = \'core.production\' AND owner_id = ? AND slot = \'core.production-poster\' AND state = \'ready\' AND attached_at IS NOT NULL', productionId))
  if (ref === 'licence:secured' || ref === 'licence:return-sent') return licenceRuleHolds(productionId, ref)
  if (ref === 'reports:all-submitted')
    return yes(await first<{ id: string }>(`SELECT r.id FROM productions_show_reports r WHERE r.production_id = ? AND r.state = 'submitted'
      AND NOT EXISTS (SELECT 1 FROM core_performances f LEFT JOIN productions_show_reports o ON o.performance_id = f.id
        WHERE f.production_id = ? AND f.state NOT IN ('cancelled', 'draft') AND (f.state = 'scheduled' AND f.ends_at >= ? OR coalesce(o.state, 'none') <> 'submitted'))
      ORDER BY r.submitted_at DESC LIMIT 1`, productionId, productionId, nowMs()))
  if (ref === 'box-office:on-sale' && await isEnabled('box-office'))
    return yes(await first<{ id: string }>('SELECT s.performance_id AS id FROM box_office_performance_sales s JOIN core_performances p ON p.id = s.performance_id WHERE p.production_id = ? AND s.state = \'on_sale\'', productionId))
  return null
}

/** licence:secured: a licence exists and every one standing is secured; licence:return-sent: and every royalty return is sent. */
async function licenceRuleHolds(productionId: string, ref: string): Promise<{ holds: boolean, sourceId: string | null }> {
  const rows = await all<{ id: string, state: string, royalty: number, sent: number }>(
    'SELECT id, state, fee_basis IN (\'per-performance\', \'royalty\', \'royalty-with-minimum\') AS royalty, return_sent_on IS NOT NULL AS sent FROM productions_licences WHERE production_id = ? ORDER BY sort', productionId)
  const secured = isSecured(rows.map(r => r.state))
  const holds = ref === 'licence:secured' ? secured : secured && rows.every(r => r.state !== 'granted' || !r.royalty || r.sent)
  return { holds, sourceId: holds ? rows[0]?.id ?? null : null }
}

/** Closes every open task of the production carrying the reference; one someone reopened by hand waits for the next event. */
export function closeByRule(unit: UnitView, productionId: string, ref: string, sourceId: string | null): void {
  unit.add({
    sql: `UPDATE productions_tasks SET state = 'done', closed_by_rule = 1, rule_source_id = ?, done_at = ?, done_by = NULL
          WHERE production_id = ? AND closes_when = ? AND state = 'open'`,
    params: [sourceId, nowMs(), productionId, ref],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { tasks: 'closed-by-rule' } })
}

/** A task given a reference by hand closes at once if it already holds, as a template's do; only that task. */
export async function closeIfHolds(unit: UnitView, productionId: string, taskId: string, ref: string | null | undefined): Promise<void> {
  if (!ref || !await ruleAvailable(ref)) return
  const now = await ruleHoldsNow(productionId, ref)
  if (!now?.holds) return
  unit.add({
    sql: 'UPDATE productions_tasks SET state = \'done\', closed_by_rule = 1, rule_source_id = ?, done_at = ?, done_by = NULL WHERE id = ? AND state = \'open\'',
    params: [now.sourceId, nowMs(), taskId],
  })
}

/** Reopens only the tasks this reference closed, once it stops holding. */
export function reopenByRule(unit: UnitView, productionId: string, ref: string): void {
  unit.add({
    sql: `UPDATE productions_tasks SET state = 'open', closed_by_rule = 0, rule_source_id = NULL, done_at = NULL
          WHERE production_id = ? AND closes_when = ? AND state = 'done' AND closed_by_rule = 1`,
    params: [productionId, ref],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { tasks: 'reopened-by-rule' } })
}

/** After a change Productions made itself: close or reopen by what now holds. */
export async function settleRule(unit: UnitView, productionId: string, ref: string, holds: { holds: boolean, sourceId: string | null }): Promise<void> {
  if (!await ruleAvailable(ref)) return
  if (holds.holds) closeByRule(unit, productionId, ref, holds.sourceId)
  else reopenByRule(unit, productionId, ref)
}
