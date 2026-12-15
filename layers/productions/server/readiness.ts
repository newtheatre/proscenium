// PD-34: Productions' further lines on a production's readiness checklist (part 4). Each reports
// only; nothing here stops a change.
import { all, first, nowMs } from '#kit'
import type { RecordCheck } from '#modules/core'
import { termWarnings } from './licence-terms'

const tab = (id: string, name: string) => `/console/programme/productions/${id}?tab=productions.${name}`

export const termsFitCheck: RecordCheck = {
  record: 'core.production',
  ability: 'productions.licence.view',
  order: 61, // not-policy: the line's place in the list
  async check(productionId) {
    const granted = await all<{ performancesLicensed: number | null, licensedFrom: string | null, licensedTo: string | null, capacityLimit: number | null }>(
      `SELECT performances_licensed AS performancesLicensed, licensed_from AS licensedFrom, licensed_to AS licensedTo, capacity_limit AS capacityLimit
        FROM productions_licences WHERE production_id = ? AND state = 'granted'`, productionId)
    if (!granted.length) return null
    const warn = await termWarnings(productionId)
    const done = granted.every(l => !warn(l).length)
    return { done, sentence: done ? 'Licence terms fit the performances' : 'The performances fall outside a licence\'s terms', link: tab(productionId, 'rights'), needed: false }
  },
}

export const stageManagerCheck: RecordCheck = {
  record: 'core.production',
  ability: 'productions.team.view',
  order: 62, // not-policy: the line's place in the list
  async check(productionId) {
    const row = await first(`SELECT 1 FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id JOIN core_terms d ON d.id = pos.department_term_id
      WHERE m.production_id = ? AND m.left_on IS NULL AND d.slug = 'stage-management'`, productionId)
    return { done: !!row, sentence: row ? 'A stage manager is on the team' : 'Nobody in stage management is on the team', link: tab(productionId, 'team'), needed: false }
  },
}

export const reportsSubmittedCheck: RecordCheck = {
  record: 'core.production',
  ability: 'productions.report.view',
  order: 63, // not-policy: the line's place in the list
  async check(productionId) {
    const production = await first<{ lastEndsAt: number | null }>('SELECT last_ends_at AS lastEndsAt FROM core_productions WHERE id = ?', productionId)
    if (!production?.lastEndsAt || production.lastEndsAt > nowMs()) return null
    const row = await first<{ n: number }>(`SELECT count(*) AS n FROM core_performances f LEFT JOIN productions_show_reports r ON r.performance_id = f.id
      WHERE f.production_id = ? AND f.state IN ('scheduled', 'completed') AND coalesce(r.state, 'none') <> 'submitted'`, productionId)
    const done = (row?.n ?? 0) === 0
    return { done, sentence: done ? 'Show reports submitted' : `${row!.n} show report${row!.n === 1 ? '' : 's'} not submitted`, link: tab(productionId, 'show-reports'), needed: false }
  },
}
