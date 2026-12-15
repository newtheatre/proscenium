// Show reports (part 3): reading a performance's report, and the lists of performances and their
// reports. Writes are in show-report-writes.ts; submitting and sending round in show-report-submit.ts.
import { all, can, first, nowMs, refuse, today, useSetting } from '#kit'
import type { Actor } from '#kit'
import { accountLabel, listTerms, readMeasure } from '#modules/core'
import { DEPARTMENT_VOCABULARY } from '../shared/productions'
import { actsOf, missingToSubmit, nextTiming } from '../shared/show-reports'
import type { NoteRow, ReportListRow, ReportPerformance, ReportSnapshot, ReportState, ShowReportView, TimingRow } from '../shared/show-reports'
import { holdsTeamFact } from './team-facts'

export interface Report { id: string, performanceId: string, productionId: string, state: ReportState, summary: string | null, showStopped: boolean, startedBy: string | null, submittedAt: number | null, distributedAt: number | null, snapshot: ReportSnapshot | null }

export async function requirePerformance(performanceId: string): Promise<ReportPerformance> {
  const row = await first<ReportPerformance>(`SELECT f.id, f.production_id AS productionId, p.title AS productionTitle, f.starts_at AS startsAt, f.ends_at AS endsAt, f.operating_day AS day, f.label, f.state
    FROM core_performances f JOIN core_productions p ON p.id = f.production_id WHERE f.id = ?`, performanceId)
  if (!row) refuse('core.not-found', 'There is no such performance.', { status: 404 })
  return row!
}

export async function reportOf(performanceId: string): Promise<Report | null> {
  const row = await first<Omit<Report, 'showStopped' | 'snapshot'> & { showStopped: number, snapshot: string | null }>(`SELECT id, performance_id AS performanceId, production_id AS productionId, state, summary,
      show_stopped AS showStopped, started_by AS startedBy, submitted_at AS submittedAt, distributed_at AS distributedAt, snapshot
    FROM productions_show_reports WHERE performance_id = ?`, performanceId)
  return row ? { ...row, showStopped: !!row.showStopped, snapshot: row.snapshot ? JSON.parse(row.snapshot) as ReportSnapshot : null } : null
}

export async function requireReport(performanceId: string): Promise<Report> {
  const report = await reportOf(performanceId)
  if (!report) refuse('productions.report.not-started', 'This performance has no show report yet.', { status: 404 })
  return report!
}

/** The visibility setting (part 6): with leads and stage management only, a plain team member cannot read. */
export async function assertMayRead(actor: Actor, performance: Pick<ReportPerformance, 'id' | 'productionId'>): Promise<void> {
  if (await useSetting('productions.reports.visible-to-team') === 'all-team') return
  const decision = await can(actor, 'productions.report.view', ['core.performance', performance.id])
  if (!decision.allowed || decision.by !== 'fact:productions.team-member' || !actor.accountId) return
  const narrow = await holdsTeamFact('lead', actor.accountId, performance.productionId) || await holdsTeamFact('stage-management', actor.accountId, performance.productionId)
  if (!narrow) refuse('productions.report.leads-only', 'Show reports here are read by leads and stage management only.', { status: 403 })
}

export async function timingsOf(reportId: string): Promise<TimingRow[]> {
  return all<TimingRow>('SELECT id, kind, act, at, source FROM productions_report_timings WHERE report_id = ? ORDER BY at, id', reportId)
}

interface NoteStored { id: string, kind: 'note' | 'addendum' | 'correction', replacesId: string | null, departmentTermId: string | null, body: string, action: number, authorId: string, createdAt: number }

/** Notes as they now read: each note at its latest correction, then addenda, oldest first. */
export async function currentNotes(reportId: string): Promise<(Omit<NoteStored, 'action' | 'kind'> & { kind: 'note' | 'addendum', action: boolean, corrected: boolean })[]> {
  const rows = await all<NoteStored>(`SELECT id, kind, replaces_id AS replacesId, department_term_id AS departmentTermId, body, action, author_id AS authorId, created_at AS createdAt
    FROM productions_report_notes WHERE report_id = ? ORDER BY created_at, id`, reportId)
  const latest = new Map<string, NoteStored>()
  for (const r of rows) if (r.kind === 'correction') latest.set(r.replacesId!, r)
  return rows.filter(r => r.kind !== 'correction').map((r) => {
    const now = latest.get(r.id) ?? r
    return { ...r, kind: r.kind as 'note' | 'addendum', departmentTermId: now.departmentTermId, body: now.body, action: !!now.action, corrected: latest.has(r.id) }
  })
}

export async function houseCountOf(performance: ReportPerformance): Promise<number | null> {
  try {
    const answer = await readMeasure('box-office.admitted', { from: performance.day, to: performance.day, scope: { production: performance.productionId }, by: ['performance'] }, null)
    return answer.state === 'ok' ? answer.rows.find(r => r.keys.performance === performance.id)?.value ?? null : null
  }
  catch {
    return null
  }
}

/** PD-49: the production's first report submitted after a whole show, other than this performance's. */
async function actsOfProduction(productionId: string, performanceId: string): Promise<number | null> {
  const row = await first<{ snapshot: string }>(`SELECT snapshot FROM productions_show_reports WHERE production_id = ? AND performance_id <> ? AND state = 'submitted'
    AND show_stopped = 0 AND snapshot IS NOT NULL ORDER BY submitted_at LIMIT 1`, productionId, performanceId)
  return row ? actsOf(JSON.parse(row.snapshot) as ReportSnapshot) : null
}

export async function showReportView(actor: Actor, performanceId: string): Promise<ShowReportView> {
  const performance = await requirePerformance(performanceId)
  await assertMayRead(actor, performance)
  const report = await reportOf(performanceId)
  const [timings, stored, departments, write, submit, acts] = await Promise.all([
    report ? timingsOf(report.id) : [],
    report ? currentNotes(report.id) : [],
    listTerms(DEPARTMENT_VOCABULARY, { group: 'production' }),
    can(actor, 'productions.report.write', ['core.performance', performanceId]),
    can(actor, 'productions.report.submit', ['core.performance', performanceId]),
    actsOfProduction(performance.productionId, performanceId),
  ])
  const names = new Map(departments.map(d => [d.id, d.label]))
  const notes: NoteRow[] = await Promise.all(stored.map(async n => ({
    id: n.id, kind: n.kind, departmentTermId: n.departmentTermId, departmentName: n.departmentTermId ? names.get(n.departmentTermId) ?? null : null,
    body: n.body, action: n.action, authorName: await accountLabel(n.authorId), mine: n.authorId === actor.accountId, corrected: n.corrected, createdAt: n.createdAt,
  })))
  const open = performance.state !== 'cancelled'
  return {
    performance,
    report: report ? { id: report.id, state: report.state, summary: report.summary, showStopped: report.showStopped, submittedAt: report.submittedAt, distributedAt: report.distributedAt, snapshot: report.snapshot } : null,
    timings,
    notes,
    missing: missingToSubmit(timings),
    next: report?.state === 'submitted' ? null : nextTiming(timings, acts),
    acts,
    houseCount: report?.snapshot?.houseCount ?? await houseCountOf(performance),
    departments: departments.map(d => ({ id: d.id, name: d.label })),
    can: { write: open && write.allowed, submit: open && submit.allowed && report?.state !== 'submitted' },
  }
}

const LIST = `SELECT f.id AS performanceId, f.production_id AS productionId, p.title AS productionTitle, f.starts_at AS startsAt, f.ends_at AS endsAt, f.label,
    f.state = 'cancelled' AS cancelled, coalesce(r.state, 'none') AS state, r.submitted_at AS submittedAt,
    (coalesce(r.state, 'none') <> 'submitted' AND f.state <> 'cancelled' AND f.ends_at + ? < ?) AS late
  FROM core_performances f JOIN core_productions p ON p.id = f.production_id LEFT JOIN productions_show_reports r ON r.performance_id = f.id`

type ListStored = Omit<ReportListRow, 'cancelled' | 'late'> & { cancelled: number, late: number }
const listRow = (r: ListStored): ReportListRow => ({ ...r, cancelled: !!r.cancelled, late: !!r.late })
const dueAfterMs = async () => (await useSetting('productions.reports.due-after') as number) * 1000 // not-policy: seconds to milliseconds

/** S5: each scheduled or played performance of a production, and its report's state. */
export async function reportsOfProduction(productionId: string): Promise<ReportListRow[]> {
  const rows = await all<ListStored>(`${LIST} WHERE f.production_id = ? AND f.state IN ('scheduled', 'completed', 'cancelled') ORDER BY f.starts_at, f.id`, await dueAfterMs(), nowMs(), productionId)
  return rows.map(listRow)
}

/** S8: every played performance whose report is not submitted, late first, for the productions the person may read. */
export async function outstandingReports(actor: Actor): Promise<ReportListRow[]> {
  const rows = await all<ListStored>(`${LIST} WHERE f.state IN ('scheduled', 'completed') AND f.ends_at < ? AND coalesce(r.state, 'none') <> 'submitted' ORDER BY f.ends_at DESC, f.id`, await dueAfterMs(), nowMs(), nowMs())
  const allowed = new Map<string, boolean>()
  const out: ReportListRow[] = []
  for (const r of rows.map(listRow)) {
    if (!allowed.has(r.productionId)) allowed.set(r.productionId, (await can(actor, 'productions.report.view', ['core.production', r.productionId])).allowed)
    if (allowed.get(r.productionId)) out.push(r)
  }
  return out.sort((a, b) => Number(b.late) - Number(a.late))
}

/** S20's start: tonight's performances whose report the person may write. */
export async function tonightsReports(actor: Actor): Promise<ReportListRow[]> {
  const rows = await all<ListStored>(`${LIST} WHERE f.operating_day = ? AND f.state IN ('scheduled', 'completed') ORDER BY f.starts_at, f.id`, await dueAfterMs(), nowMs(), await today())
  const out: ReportListRow[] = []
  for (const r of rows.map(listRow)) if ((await can(actor, 'productions.report.write', ['core.performance', r.performanceId])).allowed) out.push(r)
  return out
}
