// Rehearsal reports (rules R1 to R3): one per call once it has started; sending tells the people
// rehearsals.reports.send-to names, once; after that the report is fixed and notes are additions.
import { sql } from 'drizzle-orm'
import { all, can, first, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { listTerms, notify } from '#modules/core'
import { DEPARTMENT_VOCABULARY, listTeam } from '#modules/productions'
import { callWords } from './words'
import type { ReportAnswer, ReportInput, ReportNote, SeenReport } from '../shared/reports'

interface CallRow { id: string, production_id: string, state: string, starts_at: number }
interface NoteRow { id: string, department_term_id: string, department: string, body: string, is_action: number, done_at: number | null, added_after_send: number }

async function callOf(callId: string): Promise<CallRow> {
  return await first<CallRow>('SELECT id, production_id, state, starts_at FROM rehearsals_calls WHERE id = ?', callId) ?? refuse('core.not-found', 'There is no such call.', { status: 404 })
}

async function reportOf(callId: string): Promise<SeenReport | null> {
  const r = await first<{ id: string, state: 'draft' | 'sent', summary: string | null, sent_at: number | null }>('SELECT id, state, summary, sent_at FROM rehearsals_reports WHERE call_id = ?', callId)
  if (!r) return null
  const notes = await all<NoteRow>(`SELECT n.id, n.department_term_id, t.label AS department, n.body, n.is_action, n.done_at, n.added_after_send
    FROM rehearsals_report_notes n JOIN core_terms t ON t.id = n.department_term_id WHERE n.report_id = ? ORDER BY n.added_after_send, n.created_at, n.id`, r.id)
  return { id: r.id, state: r.state, summary: r.summary, sentAt: r.sent_at, notes: notes.map((n): ReportNote => ({ id: n.id, departmentTermId: n.department_term_id, department: n.department, body: n.body, isAction: !!n.is_action, done: n.done_at !== null, addedAfterSend: !!n.added_after_send })) }
}

/** R2: who a sent report goes to, by rehearsals.reports.send-to, each once. */
async function recipientsOf(productionId: string): Promise<{ accountId: string, name: string }[]> {
  const sendTo = await useSetting('rehearsals.reports.send-to') as 'team' | 'team-without-cast' | 'leads'
  const team = (await listTeam(productionId)).filter(m => sendTo === 'team' || (sendTo === 'leads' ? m.lead : m.departmentSlug !== 'cast'))
  return [...new Map(team.map(m => [m.accountId, { accountId: m.accountId, name: m.name }])).values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** V2, V3: the report for those who may manage it, or once sent for anyone who reads the schedule. */
export async function readReport(actor: Actor, callId: string): Promise<ReportAnswer> {
  const c = await callOf(callId)
  const canManage = !!(await can(actor, 'rehearsals.schedule.manage', ['rehearsals.call', callId])).allowed
  const report = await reportOf(callId)
  if (!canManage) return { report: report?.state === 'sent' ? report : null, canManage, recipients: [], departments: [] }
  const departments = (await listTerms(DEPARTMENT_VOCABULARY, { group: 'production' })).map(d => ({ id: d.id, label: d.label }))
  return { report, canManage, recipients: (await recipientsOf(c.production_id)).map(r => r.name), departments }
}

const lineOf = (n: { department: string, body: string, isAction: boolean }) => `${n.department}: ${n.body}${n.isAction ? ' (action)' : ''}`

async function tell(unit: UnitView, c: CallRow, report: string, key: string): Promise<void> {
  const to = await recipientsOf(c.production_id)
  if (!to.length) return
  const words = await callWords(c.id)
  await notify(unit, 'rehearsals.report.sent', {
    to: to.map(r => r.accountId),
    variables: { production: words.production, call: words.call, when: words.when, slug: words.slug, callId: c.id, report },
    dedupeKey: key,
    subject: ['rehearsals.call', c.id],
  })
}

/** R1: each note's department is a core.department term; the labels, by id. */
async function departmentsOf(input: ReportInput): Promise<Map<string, string>> {
  const wanted = [...new Set(input.notes.map(n => n.departmentTermId))]
  const found = wanted.length ? await all<{ id: string, label: string }>('SELECT id, label FROM core_terms WHERE vocabulary_key = ? AND id IN (SELECT value FROM json_each(?))', DEPARTMENT_VOCABULARY, JSON.stringify(wanted)) : []
  if (found.length !== wanted.length) refuse('rehearsals.report.department', 'Each note names one of the theatre\'s departments.', { status: 422 })
  return new Map(found.map(d => [d.id, d.label]))
}

function addNotes(unit: UnitView, { reportId, notes, after, at }: { reportId: string, notes: ReportInput['notes'], after: boolean, at: number }): void {
  if (!notes.length) return
  const rows = JSON.stringify(notes.map((n, i) => ({ id: newId('rhrn'), d: n.departmentTermId, b: n.body, a: n.isAction ? 1 : 0, s: i })))
  unit.add(sql`INSERT INTO rehearsals_report_notes (id, report_id, department_term_id, body, is_action, added_after_send, created_at)
    SELECT json_extract(value, '$.id'), ${reportId}, json_extract(value, '$.d'), json_extract(value, '$.b'), json_extract(value, '$.a'), ${after ? 1 : 0}, ${at} + json_extract(value, '$.s') FROM json_each(${rows})`)
}

/** R1, R3: writes the draft as given; once sent, the summary and notes are fixed and new notes are additions, sent at once. */
export async function saveReport(unit: UnitView, actor: Actor, callId: string, input: ReportInput): Promise<{ saved: true }> {
  const c = await callOf(callId)
  const at = nowMs()
  if (!(c.state === 'published' || c.state === 'done') || c.starts_at > at) refuse('rehearsals.report.not-yet', 'A report can be written once the call has started.', { status: 409 })
  const departments = await departmentsOf(input)
  const existing = await reportOf(callId)
  if (existing?.state === 'sent') {
    if (input.summary !== existing.summary) refuse('rehearsals.report.fixed', 'A sent report\'s summary and notes stay as they were sent.', { status: 409, remedy: 'Add a note instead; it goes out as an addition.' })
    const added = input.notes.filter(n => !n.id)
    addNotes(unit, { reportId: existing.id, notes: added, after: true, at })
    if (added.length) await tell(unit, c, `Added to the report:\n\n${added.map(n => lineOf({ ...n, department: departments.get(n.departmentTermId)! })).join('\n\n')}`, `report-addition:${existing.id}:${at}`)
  }
  else if (existing) {
    unit.add(sql`UPDATE rehearsals_reports SET summary = ${input.summary}, updated_at = ${at} WHERE id = ${existing.id} AND state = 'draft'`).expect(1, { code: 'rehearsals.report.sent', reason: 'The report was sent just now.' })
    unit.add(sql`DELETE FROM rehearsals_report_notes WHERE report_id = ${existing.id}`)
    addNotes(unit, { reportId: existing.id, notes: input.notes, after: false, at })
  }
  else {
    const reportId = newId('rhrp')
    unit.add(sql`INSERT INTO rehearsals_reports (id, call_id, summary, written_by, state, created_at, updated_at) VALUES (${reportId}, ${callId}, ${input.summary}, ${actor.accountId!}, 'draft', ${at}, ${at})`)
    addNotes(unit, { reportId, notes: input.notes, after: false, at })
  }
  unit.audit({ action: existing ? 'update' : 'create', record: ['rehearsals.call', callId], detail: { report: true, notes: input.notes.length } })
  return { saved: true }
}

/** R2: the draft sent, once, to rehearsals.reports.send-to's people, the whole report in each message. */
export async function sendReport(unit: UnitView, callId: string): Promise<{ sent: number }> {
  const c = await callOf(callId)
  const report = await reportOf(callId) ?? refuse('core.not-found', 'Write the report first.', { status: 404 })
  if (report.state === 'sent') refuse('rehearsals.report.sent', 'This report has been sent.', { status: 409 })
  const at = nowMs()
  unit.add(sql`UPDATE rehearsals_reports SET state = 'sent', sent_at = ${at}, updated_at = ${at} WHERE id = ${report.id} AND state = 'draft'`).expect(1, { code: 'rehearsals.report.sent', reason: 'This report was sent just now.' })
  await tell(unit, c, [report.summary, ...report.notes.map(lineOf)].filter(Boolean).join('\n\n'), `report:${report.id}`)
  unit.announce('rehearsals.report.sent', [{ payload: { reportId: report.id, callId, productionId: c.production_id }, record: ['rehearsals.report', report.id] }])
  unit.audit({ action: 'update', record: ['rehearsals.report', report.id], detail: { sent: true } })
  return { sent: (await recipientsOf(c.production_id)).length }
}

/** R3: an action ticked done by a manager or anyone on the team in its department. */
export async function doneNote(unit: UnitView, actor: Actor, noteId: string): Promise<{ done: true }> {
  const n = await first<{ id: string, report_id: string, call_id: string, production_id: string, department_term_id: string, is_action: number, done_at: number | null }>(
    `SELECT n.id, n.report_id, r.call_id, c.production_id, n.department_term_id, n.is_action, n.done_at FROM rehearsals_report_notes n JOIN rehearsals_reports r ON r.id = n.report_id JOIN rehearsals_calls c ON c.id = r.call_id
      WHERE n.id = ? AND r.state = 'sent'`, noteId) ?? refuse('core.not-found', 'There is no such action.', { status: 404 })
  if (!n.is_action) refuse('rehearsals.report.not-action', 'Only an action can be ticked done.', { status: 422 })
  const manages = !!(await can(actor, 'rehearsals.schedule.manage', ['rehearsals.call', n.call_id])).allowed
  const inDepartment = (await listTeam(n.production_id)).some(m => m.accountId === actor.accountId && m.departmentTermId === n.department_term_id)
  if (!manages && !inDepartment) refuse('core.access.denied', 'Only the department or the stage managers can tick this off.', { status: 403 })
  if (n.done_at !== null) return { done: true }
  const at = nowMs()
  unit.add(sql`UPDATE rehearsals_report_notes SET done_at = ${at}, done_by = ${actor.accountId!} WHERE id = ${noteId} AND done_at IS NULL`)
  unit.audit({ action: 'update', record: ['rehearsals.report', n.report_id], detail: { done: true, note: n.id } })
  return { done: true }
}
