// Reports an award owes its funder (FR-51, GR6): added on award, then sent with the day or waived with
// a reason. GR1 and GR6 reminders go to the lead once; an overdue report shows in a health check.
import { z } from 'zod'
import { all, dayInLanguage, first, newId, nowMs, refuse, retentionSeconds, today, useSetting, type Actor, type RecordRef, type UnitView } from '#kit'
import { localDateOf } from '#kit/clock'
import { notify } from '#modules/core'
import { grantApplications, REPORT_KINDS } from './db/grants'
import type { Grant } from './grants'
import { sweepGrantFiles } from './grant-files'

export const reportFields = z.object({ kind: z.enum(REPORT_KINDS), dueOn: z.iso.date() }).strict()
const note = z.string().trim().max(500) // not-policy: the column's bound
export const reportStep = z.discriminatedUnion('step', [
  z.object({ step: z.literal('send'), sentOn: z.iso.date(), note: note.nullable() }).strict(),
  z.object({ step: z.literal('waive'), note: note.min(1) }).strict(),
])

export interface GrantReport {
  id: string
  kind: (typeof REPORT_KINDS)[number]
  dueOn: string
  state: 'due' | 'sent' | 'waived'
  sentOn: string | null
  sentByName: string | null
  note: string | null
  overdue: boolean
}

export async function reportsOf(applicationId: string): Promise<GrantReport[]> {
  const day = await today()
  const rows = await all<GrantReport>(`SELECT r.id, r.kind, r.due_on AS dueOn, r.state, r.sent_on AS sentOn, coalesce(a.preferred_name, a.name) AS sentByName, r.note,
    r.state = 'due' AND r.due_on < ?2 AS overdue
    FROM fundraising_grant_reports r LEFT JOIN core_accounts a ON a.id = r.sent_by_id WHERE r.application_id = ?1 ORDER BY r.due_on, r.created_at`, applicationId, day)
  return rows.map(r => ({ ...r, overdue: !!r.overdue }))
}

export async function requireReport(g: Grant, reportId: string): Promise<GrantReport> {
  return (await reportsOf(g.id)).find(r => r.id === reportId) ?? refuse('core.not-found', 'There is no such report.', { status: 404 })
}

const CHANGED = { code: 'fundraising.grant.report-changed', reason: 'This report changed while you were looking at it.' }

/** GR6: only an award owes reports. */
export function addReport(unit: UnitView, g: Grant, input: z.infer<typeof reportFields>): string {
  if (g.state !== 'awarded') refuse('fundraising.grant.not-awarded', 'Only an awarded application owes reports.', { status: 409 })
  const id = newId('ggr')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_grant_reports (id, application_id, kind, due_on, state, created_at, updated_at)
      SELECT ?, id, ?, ?, 'due', ?, ? FROM fundraising_grant_applications WHERE id = ? AND state = 'awarded'`,
    params: [id, input.kind, input.dueOn, at, at, g.id],
  }).expect(1, { code: 'fundraising.grant.changed', reason: 'This application changed while you were looking at it.' })
  unit.audit({ action: 'create', record: ['fundraising.grant', g.id], detail: { report: id, kind: input.kind } })
  return id
}

export async function settleReport(unit: UnitView, actor: Actor, [g, r]: [Grant, GrantReport], input: z.infer<typeof reportStep>): Promise<void> {
  if (r.state !== 'due') refuse('fundraising.grant.report-done', 'This report has already been sent or waived.', { status: 409 })
  if (input.step === 'send' && input.sentOn > await today())
    refuse('fundraising.grant.date-ahead', 'That day has not come yet.', { status: 422, fields: { sentOn: 'fundraising.grant.date-ahead' } })
  const [state, sentOn, by] = input.step === 'send' ? ['sent', input.sentOn, actor.accountId] : ['waived', null, null]
  unit.add({
    sql: "UPDATE fundraising_grant_reports SET state = ?, sent_on = ?, sent_by_id = ?, note = ?, updated_at = ? WHERE id = ? AND state = 'due'",
    params: [state, sentOn, by, input.note || null, nowMs(), r.id],
  }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['fundraising.grant', g.id], detail: { report: r.id, to: state } })
}

/** A report added by mistake goes while it is still due. */
export function removeReport(unit: UnitView, g: Grant, r: GrantReport): void {
  if (r.state !== 'due') refuse('fundraising.grant.report-done', 'This report has already been sent or waived.', { status: 409 })
  unit.add({ sql: "DELETE FROM fundraising_grant_reports WHERE id = ? AND state = 'due'", params: [r.id] }).expect(1, CHANGED)
  unit.audit({ action: 'delete', record: ['fundraising.grant', g.id], detail: { report: r.id } })
}

const DAYS = (seconds: number) => Math.floor(seconds / 86400) // not-policy: seconds in a day
const AWARDED_DUE = "r.state = 'due' AND g.state = 'awarded'"

/** Reports still due on awards, oldest first, flagged once past their day. */
export async function reportsDue(): Promise<{ grantId: string, reportId: string, title: string, kind: string, dueOn: string, overdue: boolean }[]> {
  const rows = await all<{ grantId: string, reportId: string, title: string, kind: string, dueOn: string, overdue: number }>(
    `SELECT g.id AS grantId, r.id AS reportId, g.title, r.kind, r.due_on AS dueOn, r.due_on < ? AS overdue
      FROM fundraising_grant_reports r JOIN fundraising_grant_applications g ON g.id = r.application_id WHERE ${AWARDED_DUE} ORDER BY r.due_on`, await today())
  return rows.map(r => ({ ...r, overdue: !!r.overdue }))
}

/** GR1 and GR6, daily: the lead hears once of a deadline and of each report coming due, all in one notify for each. */
export async function remindGrants(unit: UnitView): Promise<void> {
  const deadline = await useSetting('fundraising.grants.deadline-notice') as number
  const soon = await all<{ id: string, title: string, funder: string, deadlineAt: number, lead: string }>(
    `SELECT id, title, funder_name AS funder, deadline_at AS deadlineAt, lead_id AS lead FROM fundraising_grant_applications
      WHERE state IN ('planned', 'drafting') AND deadline_at > ?1 AND deadline_at - ?2 <= ?1`, nowMs(), deadline * 1000) // not-policy: milliseconds in a second
  if (soon.length) {
    await notify(unit, 'fundraising.grant-deadline', {
      to: await Promise.all(soon.map(async g => ({ accountId: g.lead, variables: { title: g.title, funder: g.funder, date: await dayInLanguage(await localDay(g.deadlineAt)) }, dedupeKey: `grant-deadline:${g.id}`, subject: ['fundraising.grant', g.id] as RecordRef }))),
    })
  }
  const notice = DAYS(await useSetting('fundraising.grants.report-notice') as number)
  const due = await all<{ id: string, grantId: string, title: string, funder: string, dueOn: string, lead: string }>(
    `SELECT r.id, g.id AS grantId, g.title, g.funder_name AS funder, r.due_on AS dueOn, g.lead_id AS lead
      FROM fundraising_grant_reports r JOIN fundraising_grant_applications g ON g.id = r.application_id
      WHERE ${AWARDED_DUE} AND date(r.due_on, '-' || ?2 || ' days') <= ?1`, await today(), notice)
  if (due.length) {
    await notify(unit, 'fundraising.grant-report-due', {
      to: await Promise.all(due.map(async r => ({ accountId: r.lead, variables: { title: r.title, funder: r.funder, date: await dayInLanguage(r.dueOn) }, dedupeKey: `grant-report:${r.id}`, subject: ['fundraising.grant', r.grantId] as RecordRef }))),
    })
  }
}

const localDay = async (ms: number) => localDateOf(ms, await useSetting('core.locale.time-zone') as string)

const PAST_RETENTION = "state IN ('declined', 'withdrawn', 'closed') AND date(ended_on, '+' || ?1 || ' days') < ?2"

/** The contact and files of a finished application go once the retention has passed since it ended. */
export async function sweepGrants(unit: UnitView): Promise<void> {
  const days = DAYS(await retentionSeconds(grantApplications) ?? 0)
  const params = [days, await today()]
  await sweepGrantFiles(unit, PAST_RETENTION, params)
  const ended = `${PAST_RETENTION} AND (contact_name IS NOT NULL OR contact_email IS NOT NULL)`
  const count = (await first<{ n: number }>(`SELECT count(*) AS n FROM fundraising_grant_applications WHERE ${ended}`, ...params))?.n ?? 0
  if (!count) return
  unit.add({ sql: `UPDATE fundraising_grant_applications SET contact_name = NULL, contact_email = NULL, updated_at = ?3 WHERE ${ended}`, params: [...params, nowMs()] })
  unit.audit({ action: 'erase', detail: { grantContacts: count } })
}
