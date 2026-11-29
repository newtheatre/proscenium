// PD-29: Front of house's timings fill the report's act times, marked as theirs. A correction moves a
// prefill only while it is still Front of house's: a typed time always wins.
import { sql } from 'drizzle-orm'
import { first, newId, nowMs } from '#kit'
import type { UnitView } from '#kit'
import { requirePerformance } from './show-reports'
import { startReport } from './show-report-writes'

/** curtain_up is act 1 up, the interval act 1 down and act 2 up, curtain_down the last act's down. */
async function mapped(performanceId: string, kind: string): Promise<{ kind: 'act-up' | 'act-down', act: number } | null> {
  if (kind === 'curtain_up') return { kind: 'act-up', act: 1 }
  if (kind === 'interval_start') return { kind: 'act-down', act: 1 }
  if (kind === 'interval_end') return { kind: 'act-up', act: 2 }
  if (kind !== 'curtain_down') return null
  const last = await first<{ act: number | null }>(`SELECT max(t.act) AS act FROM productions_report_timings t JOIN productions_show_reports r ON r.id = t.report_id
    WHERE r.performance_id = ? AND t.kind = 'act-up'`, performanceId)
  return { kind: 'act-down', act: last?.act ?? 1 }
}

export async function prefillTiming(unit: UnitView, input: { performanceId: string, timingId: string, kind: string, at: number }): Promise<boolean> {
  const target = await mapped(input.performanceId, input.kind)
  if (!target) return false
  const performance = await requirePerformance(input.performanceId)
  if (performance.state === 'cancelled') return false
  startReport(unit, performance, null)
  const now = nowMs()
  const draft = sql`(SELECT id FROM productions_show_reports WHERE performance_id = ${input.performanceId} AND state = 'draft')`
  unit.add(sql`INSERT INTO productions_report_timings (id, report_id, kind, act, at, source, front_of_house_timing_id, created_at, updated_at)
    SELECT ${newId('prtm')}, r.id, ${target.kind}, ${target.act}, ${input.at}, 'front-of-house', ${input.timingId}, ${now}, ${now}
    FROM productions_show_reports r WHERE r.performance_id = ${input.performanceId} AND r.state = 'draft'
      AND NOT EXISTS (SELECT 1 FROM productions_report_timings t WHERE t.report_id = r.id AND t.kind = ${target.kind} AND t.act = ${target.act})`)
  unit.add(sql`UPDATE productions_report_timings SET at = ${input.at}, front_of_house_timing_id = ${input.timingId}, updated_at = ${now}
    WHERE report_id = ${draft} AND kind = ${target.kind} AND act = ${target.act} AND source = 'front-of-house'`)
  unit.audit({ action: 'update', record: ['core.performance', input.performanceId], detail: { timing: input.timingId } })
  return true
}
