// Schedules (rules S1 to S8, REP-14 to REP-16): a report run on a cadence as its owner and sent by
// email to people checked at the moment of sending. The slot is claimed by a conditional write.
import { sql } from 'drizzle-orm'
import { all, can, createUnit, first, isRefusal, newId, nowMs, refuse, siteWords, theatreTimeZone, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql, inAccountScope } from '#kit/accounts'
import { accountLabel, accountLabels, holdersOf, listMeasures, listSeasons, notify } from '#modules/core'
import { nextSlot, type Cadence, type Calendar, type Slot } from '#kit/cadence'
import { readyMadeReports } from './ready-made'
import { queueRun, questionWords, viewOf, type Headline, type RunQuestion } from './runs'
import { runById } from './run-rows'
import type { PeriodRule, ReportColumn } from '../shared/reports'
import type { SchedulesAnswer } from '../shared/schedules'

const RECORD = 'reports.schedule'
const MANAGE = 'reports.schedule.manage'
const FAILURES_TO_PAUSE = 3 // not-policy: rule S7's three failures in a row

export type ScheduleState = 'active' | 'paused' | 'ended'
export type PauseReason = 'by-person' | 'owner-lost-ability' | 'failed-three-times' | 'report-archived' | 'no-recipients'

export interface ScheduleInput {
  report: string
  scope?: { kind: string, id: string } | null
  cadence: Cadence
  onDay?: number | null
  sendAt: string
  periodRule: Exclude<PeriodRule, 'chosen'>
  recipients: string[]
}

export interface ScheduleRow {
  id: string
  definition_id: string | null
  report_key: string | null
  scope_id: string | null
  cadence: Cadence
  on_day: number | null
  send_at: string
  period_rule: Exclude<PeriodRule, 'chosen'>
  next_due_at: number | null
  owner_id: string
  state: ScheduleState
  paused_reason: PauseReason | null
  failures: number
}

const person = (accountId: string): Actor => ({ kind: 'person', accountId })
const reportOf = (row: Pick<ScheduleRow, 'definition_id' | 'report_key'>) => row.definition_id ?? row.report_key!
const slotOf = (row: Pick<ScheduleRow, 'cadence' | 'on_day' | 'send_at'>): Slot => ({ cadence: row.cadence, onDay: row.on_day, sendAt: row.send_at })
const scopeOf = (scopeId: string | null) => {
  if (!scopeId) return undefined
  const [kind, id] = scopeId.split(':') as [string, string]
  return { kind: kind as 'season' | 'production' | 'venue', id }
}
const scopeRecord = (scopeId: string | null) => scopeOf(scopeId)?.kind === 'production' ? ['core.production', scopeOf(scopeId)!.id] as const : undefined

/** The theatre's calendar for working out slots: its time zone, the committee year's end and each season's end. */
export async function calendar(): Promise<Calendar> {
  return {
    timeZone: await theatreTimeZone(),
    yearEnd: (await useSetting('core.organisation.year-end') as string | null) ?? '07-31',
    seasonEnds: (await listSeasons()).map(s => s.endsOn).filter((d): d is string => !!d),
  }
}

export async function scheduleById(id: string): Promise<ScheduleRow | null> {
  return await first<ScheduleRow>('SELECT * FROM reports_schedules WHERE id = ?', id)
}

/** Whether a person may receive this report for this scope now: view there and every figure's ability (S1, S5). */
// The person asking is checked as they are now; anyone else as their account's grants stand.
async function mayReceive(who: string | Actor, columns: ReportColumn[], scopeId: string | null): Promise<boolean> {
  const record = scopeRecord(scopeId)
  const reader = typeof who === 'string' ? person(who) : who
  if (!(await can(reader, 'reports.report.view' as never, record)).allowed) return false
  const abilities = new Map((await listMeasures(null)).map(m => [m.id, m.ability]))
  for (const c of columns) {
    if (c.kind !== 'figure' || c.gone) continue
    const ability = abilities.get(c.id)
    if (ability && !(await can(reader, ability as never, record)).allowed) return false
  }
  return true
}

const LAST_DAY: Partial<Record<Cadence, number>> = { weekly: 7, monthly: 28 } // not-policy: days of the week, and a day every month has

/** A weekly or monthly schedule names its day; the others send on a day of their own. */
function dayFits(cadence: Cadence, day: number | null): boolean {
  const last = LAST_DAY[cadence]
  return last ? day !== null && day >= 1 && day <= last : day === null
}

/** Checks a schedule's question and people as `actor` would own it, answering what to store (S1). */
async function checked(actor: Actor, input: ScheduleInput): Promise<{ scopeId: string | null, saved: boolean, recipients: string[] }> {
  const view = await viewOf(input.report, actor, { scope: input.scope as never, period: input.periodRule })
  if (view.kind === 'people') refuse('reports.people.not-shareable', 'A report about named people cannot be scheduled.', { status: 422 })
  // The production playing now moves on, so a schedule names its record (K5).
  if (view.scopeKind !== 'none' && (!view.scope.id || view.scope.current)) refuse('reports.schedule.no-scope', 'A schedule needs a fixed record: choose what the report is about.', { status: 422, fields: { scope: 'Choose one.' } })
  if (!dayFits(input.cadence, input.onDay ?? null)) refuse('reports.schedule.day', 'Choose the day it sends.', { status: 422, fields: { onDay: 'Choose a day.' } })
  const recipients = [...new Set(input.recipients)]
  if (!recipients.length) refuse('reports.schedule.no-one', 'Choose who it goes to.', { status: 422, fields: { recipients: 'Choose at least one person.' } })
  const others = recipients.some(r => r !== actor.accountId)
  if (others && !(await can(actor, MANAGE as never)).allowed) refuse('reports.schedule.others', 'You may schedule a report to yourself only.', { status: 403, fields: { recipients: 'Only yourself.' } })
  const scopeId = view.scope.id ? `${view.scope.kind}:${view.scope.id}` : null
  for (const r of recipients) {
    if (!(await mayReceive(r === actor.accountId ? actor : r, view.columns, scopeId))) refuse('reports.schedule.recipient', `${await accountLabel(r)} may not see this report.`, { status: 422, fields: { recipients: 'Everyone must be able to see the report.' } })
  }
  return { scopeId, saved: view.source === 'saved', recipients }
}

async function underLimit(ownerId: string, except?: string): Promise<void> {
  const limit = await useSetting('reports.schedules.per-owner') as number
  const row = await first<{ n: number }>("SELECT count(*) AS n FROM reports_schedules WHERE owner_id = ? AND state = 'active' AND id IS NOT ?", ownerId, except ?? null) // exact-account: a limit on what this account owns
  if ((row?.n ?? 0) >= limit) refuse('reports.schedule.limit', `One person may run at most ${limit} schedules. End or pause one first.`, { status: 422 })
}

function writeRecipients(unit: UnitView, id: string, recipients: string[]): void {
  unit.add({ sql: 'DELETE FROM reports_schedule_recipients WHERE schedule_id = ?', params: [id] })
  for (const r of recipients) unit.add({ sql: 'INSERT INTO reports_schedule_recipients (schedule_id, account_id) VALUES (?, ?)', params: [id, r] })
}

/** Makes a schedule owned by the person making it (S1). */
export async function createSchedule(unit: UnitView, actor: Actor, input: ScheduleInput): Promise<{ id: string }> {
  const id = newId('rpsh')
  const { scopeId, saved, recipients } = await checked(actor, input)
  await underLimit(actor.accountId!)
  const at = nowMs()
  const due = nextSlot(slotOf({ cadence: input.cadence, on_day: input.onDay ?? null, send_at: input.sendAt }), at, await calendar())
  unit.add({
    sql: `INSERT INTO reports_schedules (id, definition_id, report_key, scope_id, cadence, on_day, send_at, period_rule, next_due_at, owner_id, state, failures, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`,
    params: [id, saved ? input.report : null, saved ? null : input.report, scopeId, input.cadence, input.onDay ?? null, input.sendAt, input.periodRule, due, actor.accountId!, at, at],
  })
  writeRecipients(unit, id, recipients)
  unit.audit({ action: 'create', record: [RECORD, id], detail: { report: input.report, cadence: input.cadence, recipients: recipients.length } })
  return { id }
}

/** Changes a schedule's cadence, question or people, checked as its owner would hold it. */
export async function changeSchedule(unit: UnitView, actor: Actor, id: string, input: Omit<ScheduleInput, 'report'>): Promise<void> {
  const row = await scheduleById(id) ?? refuse('reports.schedule.unknown', 'There is no such schedule.', { status: 404 })
  if (row.state === 'ended') refuse('reports.schedule.ended', 'This schedule has ended.', { status: 409 })
  const { scopeId, recipients } = await checked(actor, { ...input, report: reportOf(row), scope: input.scope ?? scopeOf(row.scope_id) ?? null })
  const at = nowMs()
  const due = row.state === 'active' ? nextSlot(slotOf({ cadence: input.cadence, on_day: input.onDay ?? null, send_at: input.sendAt }), at, await calendar()) : null
  unit.add({
    sql: "UPDATE reports_schedules SET scope_id = ?, cadence = ?, on_day = ?, send_at = ?, period_rule = ?, next_due_at = ?, updated_at = ? WHERE id = ? AND state <> 'ended'",
    params: [scopeId, input.cadence, input.onDay ?? null, input.sendAt, input.periodRule, due, at, id],
  }).expect(1)
  writeRecipients(unit, id, recipients)
  unit.audit({ action: 'update', record: [RECORD, id], detail: { cadence: input.cadence, recipients: recipients.length } })
}

export type ScheduleAction = 'pause' | 'resume' | 'take-over' | 'end'

/** Pauses, resumes, takes over or ends a schedule (S6). Resuming works out a fresh slot. */
export async function actOnSchedule(unit: UnitView, actor: Actor, id: string, action: ScheduleAction): Promise<void> {
  const row = await scheduleById(id) ?? refuse('reports.schedule.unknown', 'There is no such schedule.', { status: 404 })
  const at = nowMs()
  if (row.state === 'ended') refuse('reports.schedule.ended', 'This schedule has ended.', { status: 409 })
  if (action === 'pause') {
    unit.add({ sql: "UPDATE reports_schedules SET state = 'paused', paused_reason = 'by-person', next_due_at = NULL, updated_at = ? WHERE id = ? AND state = 'active'", params: [at, id] }).expect(1, { code: 'reports.schedule.not-active', reason: 'This schedule is not running.' })
    unit.announce('reports.schedule.paused', { scheduleId: id, reason: 'by-person' }, { record: [RECORD, id] })
  }
  else if (action === 'resume') {
    await resumable(row)
    const due = nextSlot(slotOf(row), at, await calendar())
    unit.add({ sql: "UPDATE reports_schedules SET state = 'active', paused_reason = NULL, failures = 0, next_due_at = ?, updated_at = ? WHERE id = ? AND state = 'paused'", params: [due, at, id] }).expect(1, { code: 'reports.schedule.not-paused', reason: 'This schedule is not paused.' })
  }
  else if (action === 'take-over') {
    if (row.state === 'active') await underLimit(actor.accountId!, id)
    unit.add({ sql: "UPDATE reports_schedules SET owner_id = ?, updated_at = ? WHERE id = ? AND state <> 'ended'", params: [actor.accountId!, at, id] }).expect(1)
  }
  else {
    unit.add({ sql: "UPDATE reports_schedules SET state = 'ended', paused_reason = NULL, next_due_at = NULL, updated_at = ? WHERE id = ? AND state <> 'ended'", params: [at, id] }).expect(1)
  }
  unit.audit({ action: 'state', record: [RECORD, id], detail: { action } })
}

/** Undoing an archive resumes the schedules it paused (REP-13); one that could not resume stays paused. */
export async function resumeArchived(unit: UnitView, definitionId: string, ids: readonly string[]): Promise<void> {
  const at = nowMs()
  const dates = await calendar()
  for (const id of new Set(ids)) {
    const row = await scheduleById(id)
    if (row?.definition_id !== definitionId || row.state !== 'paused' || row.paused_reason !== 'report-archived') continue
    try {
      await resumable(row)
    }
    catch (error) {
      if (isRefusal(error)) continue
      throw error
    }
    unit.add({ sql: "UPDATE reports_schedules SET state = 'active', paused_reason = NULL, next_due_at = ?, updated_at = ? WHERE id = ? AND state = 'paused' AND paused_reason = 'report-archived'", params: [nextSlot(slotOf(row), at, dates), at, id] })
    unit.audit({ action: 'state', record: [RECORD, id], detail: { action: 'resume' } })
  }
}

/** A schedule resumes only while its owner may still read it and is under the limit. */
async function resumable(row: ScheduleRow): Promise<void> {
  try {
    await viewOf(reportOf(row), person(row.owner_id), { scope: scopeOf(row.scope_id), period: row.period_rule })
  }
  catch (error) {
    if (isRefusal(error)) refuse('reports.schedule.owner-cannot-read', 'Its owner can no longer see this report. Take it over first.', { status: 409 })
    throw error
  }
  await underLimit(row.owner_id, row.id)
}

// ---------------------------------------------------------------------------------------------
// The task and the send

/** The task (S2, S3): claims each due slot once, moves it to the next slot after now and queues the run as the owner. */
export async function runDueSchedules(): Promise<void> {
  const at = nowMs()
  const cal = await calendar()
  const due = await all<ScheduleRow>("SELECT * FROM reports_schedules WHERE state = 'active' AND (next_due_at <= ? OR (next_due_at IS NULL AND cadence = 'season-end'))", at)
  for (const row of due) {
    const next = nextSlot(slotOf(row), at, cal)
    if (row.next_due_at === null) {
      if (next !== null) await fillSlot(row.id, next)
      continue
    }
    if (await claim(row, next)) await queueScheduled(row)
  }
}

async function fillSlot(id: string, next: number): Promise<void> {
  const unit = createUnit()
  unit.add({ sql: "UPDATE reports_schedules SET next_due_at = ?, updated_at = ? WHERE id = ? AND state = 'active' AND next_due_at IS NULL", params: [next, nowMs(), id] })
  unit.audit({ action: 'update', record: [RECORD, id], detail: { slot: 'filled' } })
  await unit.commit()
}

/** One conditional write on the slot: only the tick that moves it from `due` queues the run. */
async function claim(row: ScheduleRow, next: number | null): Promise<boolean> {
  try {
    const unit = createUnit()
    unit.add({ sql: "UPDATE reports_schedules SET next_due_at = ?, updated_at = ? WHERE id = ? AND state = 'active' AND next_due_at = ?", params: [next, nowMs(), row.id, row.next_due_at] }).expect(1)
    unit.audit({ action: 'update', record: [RECORD, row.id], detail: { slot: 'claimed' } })
    await unit.commit()
    return true
  }
  catch (error) {
    if (isRefusal(error)) return false
    throw error
  }
}

/** Queues the run as the owner (S4); an owner who can no longer read the report pauses it (S6). */
async function queueScheduled(row: ScheduleRow): Promise<void> {
  try {
    const unit = createUnit()
    await queueRun(unit.view(), person(row.owner_id), reportOf(row), { scope: scopeOf(row.scope_id), period: row.period_rule, scheduleId: row.id })
    await unit.commit()
  }
  catch (error) {
    if (!isRefusal(error)) throw error
    await pause(row, 'owner-lost-ability')
  }
}

async function pause(row: ScheduleRow, reason: PauseReason): Promise<void> {
  const unit = createUnit()
  unit.add({ sql: "UPDATE reports_schedules SET state = 'paused', paused_reason = ?, next_due_at = NULL, updated_at = ? WHERE id = ? AND state = 'active'", params: [reason, nowMs(), row.id] }).expect(1)
  unit.audit({ action: 'state', record: [RECORD, row.id], detail: { to: 'paused', reason } })
  unit.announce('reports.schedule.paused', { scheduleId: row.id, reason }, { record: [RECORD, row.id] })
  const told = reason === 'owner-lost-ability' ? [row.owner_id, ...(await holdersOf(MANAGE))] : [row.owner_id]
  await notify(unit.view(), 'reports.schedule-paused', { to: [...new Set(told)], variables: { report: await reportName(row), reason: siteWords()(`reports.schedules.paused-because.${reason}`) }, dedupeKey: `paused:${row.id}:${nowMs()}`, subject: { type: RECORD, id: row.id } })
  try {
    await unit.commit()
  }
  catch (error) {
    // Paused already, by a person or another tick.
    if (!isRefusal(error)) throw error
  }
}

/**
 * REP-28: erasure takes the person off every schedule. A running schedule left with nobody to send to
 * pauses (`no-recipients`) and its owner is told, unless the owner is the person erased.
 */
export async function leaveSchedules(unit: UnitView, accountId: string): Promise<void> {
  const emptied = await all<ScheduleRow & { owner_erased: number }>(
    `SELECT s.*, s.owner_id IN (${accountScopeSql('?1')}) AS owner_erased FROM reports_schedules s WHERE s.state = 'active'
       AND EXISTS (SELECT 1 FROM reports_schedule_recipients r WHERE r.schedule_id = s.id AND r.account_id IN (${accountScopeSql('?1')}))
       AND NOT EXISTS (SELECT 1 FROM reports_schedule_recipients r WHERE r.schedule_id = s.id AND r.account_id NOT IN (${accountScopeSql('?1')}))`,
    accountId,
  )
  unit.add(sql`DELETE FROM reports_schedule_recipients WHERE ${inAccountScope('account_id', accountId)}`)
  if (!emptied.length) return
  const at = nowMs()
  unit.add({ sql: "UPDATE reports_schedules SET state = 'paused', paused_reason = 'no-recipients', next_due_at = NULL, updated_at = ? WHERE state = 'active' AND id IN (SELECT value FROM json_each(?))", params: [at, JSON.stringify(emptied.map(r => r.id))] })
    .expect(emptied.length)
  const reason = siteWords()('reports.schedules.paused-because.no-recipients')
  const told: { accountId: string, variables: Record<string, string>, dedupeKey: string }[] = []
  for (const row of emptied) {
    unit.audit({ action: 'state', record: [RECORD, row.id], detail: { to: 'paused', reason: 'no-recipients' } })
    unit.announce('reports.schedule.paused', { scheduleId: row.id, reason: 'no-recipients' }, { record: [RECORD, row.id] })
    if (!row.owner_erased) told.push({ accountId: row.owner_id, variables: { report: await reportName(row), reason }, dedupeKey: `paused:${row.id}:${at}` })
  }
  if (told.length) await notify(unit, 'reports.schedule-paused', { to: told })
}

async function reportName(row: Pick<ScheduleRow, 'definition_id' | 'report_key'>): Promise<string> {
  if (row.definition_id) return (await first<{ name: string }>('SELECT name FROM reports_definitions WHERE id = ?', row.definition_id))?.name ?? ''
  const found = (await readyMadeReports()).find(r => r.report.id === row.report_key)
  return found ? siteWords()(found.report.label) : row.report_key!
}

/** After a scheduled run (S5, S7, S8): send headline figures to each recipient who may see them, or count a failure. */
export async function afterScheduledRun(runId: string): Promise<void> {
  const run = await runById(runId)
  const scheduleId = run?.schedule_id
  if (!run || !scheduleId || (run.state !== 'done' && run.state !== 'failed')) return
  const row = await scheduleById(scheduleId)
  if (!row || row.state === 'ended') return
  if (run.state === 'failed') return await failed(row)
  await send(row, runId, JSON.parse(run.question) as RunQuestion, JSON.parse(run.headline ?? '[]') as Headline[])
}

async function failed(row: ScheduleRow): Promise<void> {
  const unit = createUnit()
  unit.add({ sql: 'UPDATE reports_schedules SET failures = failures + 1, updated_at = ? WHERE id = ?', params: [nowMs(), row.id] })
  unit.audit({ action: 'update', record: [RECORD, row.id], detail: { failures: row.failures + 1 } })
  await unit.commit()
  if (row.failures + 1 >= FAILURES_TO_PAUSE && row.state === 'active') await pause(row, 'failed-three-times')
}

async function send(row: ScheduleRow, runId: string, question: RunQuestion, headline: Headline[]): Promise<void> {
  const people = await all<{ account_id: string, skipped_at: number | null }>('SELECT account_id, min(skipped_at) AS skipped_at FROM reports_schedule_recipients WHERE schedule_id = ? GROUP BY account_id', row.id)
  if (!people.length) return await pause(row, 'no-recipients')
  const at = nowMs()
  const unit = createUnit()
  const view = unit.view()
  const report = await reportName(row)
  const sending: string[] = []
  const skipped: string[] = []
  for (const p of people) (await mayReceive(p.account_id, question.columns, row.scope_id) ? sending : skipped).push(p.account_id)
  for (const accountId of skipped) view.add({ sql: 'UPDATE reports_schedule_recipients SET skipped_at = ? WHERE schedule_id = ? AND account_id = ?', params: [at, row.id, accountId] }) // exact-account: the row names this person
  const firstSkips = people.filter(p => skipped.includes(p.account_id) && p.skipped_at === null).map(p => p.account_id)
  if (firstSkips.length) {
    const names = await accountLabels(firstSkips)
    await notify(view, 'reports.recipient-skipped', { to: firstSkips.map(a => ({ accountId: row.owner_id, variables: { report, person: names[a] || siteWords()('reports.schedules.someone') }, dedupeKey: `skipped:${row.id}:${a}` })), subject: { type: RECORD, id: row.id } })
  }
  if (sending.length) {
    const [period] = await questionWords(question)
    await notify(view, 'reports.scheduled-sent', { to: sending, variables: { report, period: period!, figures: await figureLines(question, headline) || siteWords()('reports.schedules.no-figures'), run: runId }, dedupeKey: `sent:${runId}`, subject: { type: 'reports.run', id: runId } })
  }
  view.add({ sql: 'UPDATE reports_schedules SET failures = 0, updated_at = ? WHERE id = ?', params: [at, row.id] })
  view.audit({ action: 'update', record: [RECORD, row.id], detail: { sent: sending.length, skipped: skipped.length } })
  await unit.commit()
}

/** Up to six headline figures as lines of the email (S8): a name and a value, never the table. */
async function figureLines(question: RunQuestion, headline: Headline[]): Promise<string> {
  return (await headlineRows(question, headline)).map(r => `- ${r.label}: ${r.value}`).join('\n')
}

/** Each headline figure's label and value in words, as an email or a handover pack shows them. */
export async function headlineRows(question: RunQuestion, headline: Headline[]): Promise<{ label: string, value: string }[]> {
  const say = siteWords()
  const language = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const currency = (await useSetting('core.locale.currency') as string | null) ?? 'GBP'
  const columns = new Map(question.columns.filter(c => c.kind === 'figure').map(c => [c.id, c]))
  return headline.map((h) => {
    const c = columns.get(h.measure)
    return { label: c && c.kind === 'figure' ? say(c.label) : h.measure, value: valueText(c?.unit ?? 'count', h, language, h.currency ?? currency) }
  })
}

function valueText(unit: string, h: Headline, language: string, currency: string): string {
  if (unit === 'money') {
    const format = new Intl.NumberFormat(language, { style: 'currency', currency })
    return format.format(h.value / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2)) // not-policy: minor units to major
  }
  if (unit === 'percent') return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(h.value)}%`
  if (unit === 'minutes') return siteWords()('reports.units.hours-minutes', { hours: Math.floor(h.value / 60), minutes: h.value % 60 }) // not-policy: minutes in an hour
  return new Intl.NumberFormat(language).format(h.value)
}

/** Schedules this person may see: every one for a manager, their own otherwise (newest first). */
export async function listSchedules(actor: Actor): Promise<SchedulesAnswer> {
  const manager = (await can(actor, MANAGE as never)).allowed
  const rows = manager
    ? await all<ScheduleRow & { created_at: number }>('SELECT * FROM reports_schedules ORDER BY created_at DESC')
    : await all<ScheduleRow & { created_at: number }>('SELECT * FROM reports_schedules WHERE owner_id = ? ORDER BY created_at DESC', actor.accountId) // exact-account: what this account owns
  const people = await all<{ schedule_id: string, account_id: string }>(`SELECT DISTINCT schedule_id, account_id FROM reports_schedule_recipients WHERE schedule_id IN (SELECT id FROM reports_schedules${manager ? '' : ' WHERE owner_id = ?'})`, ...(manager ? [] : [actor.accountId])) // exact-account: what this account owns
  const names = await accountLabels([...new Set([...rows.map(r => r.owner_id), ...people.map(p => p.account_id)])])
  const readyMade = new Map((await readyMadeReports()).map(r => [r.report.id, r.report.label]))
  const saved = new Map((await all<{ id: string, name: string }>('SELECT id, name FROM reports_definitions WHERE id IN (SELECT definition_id FROM reports_schedules WHERE definition_id IS NOT NULL)')).map(d => [d.id, d.name]))
  return {
    mayManageAll: manager,
    me: actor.accountId!,
    sendAt: await useSetting('reports.schedules.send-at') as string,
    schedules: rows.map(r => ({
      id: r.id,
      report: { id: reportOf(r), name: r.definition_id ? { text: saved.get(r.definition_id) ?? '' } : { key: readyMade.get(r.report_key!) ?? 'reports.figure-gone' } },
      scope: r.scope_id,
      cadence: r.cadence,
      onDay: r.on_day,
      sendAt: r.send_at,
      periodRule: r.period_rule,
      recipients: people.filter(p => p.schedule_id === r.id).map(p => ({ accountId: p.account_id, name: names[p.account_id] ?? '' })),
      owner: { accountId: r.owner_id, name: names[r.owner_id] ?? '', me: r.owner_id === actor.accountId },
      state: r.state,
      pausedReason: r.paused_reason,
      nextDueAt: r.next_due_at,
      mayManage: manager || r.owner_id === actor.accountId,
    })),
  }
}
