// Scheduled exports (IE-30, rules E-12 and E-13): a profile's file for last week or last month, taken
// as whoever made the schedule and emailed to an office as a link to the kept file, never the file.
// With only_closed it waits until every day of the range is closed; a slot is claimed once by a
// conditional write on next_due_at, and the slot after it is the next one due.
import { z } from 'zod'
import { all, can, createUnit, dayInLanguage, first, log, newId, nowMs, refuse, siteUrl, theatreTimeZone, type Actor, type UnitView } from '#kit'
import { lastPeriod, nextSlot, weekStart, type Slot } from '#kit/cadence'
import { localDateOf } from '#kit/clock'
import { fileUrl, notifyAddress } from '#modules/core'
import { isWholePeriods, rangeClosed } from '#modules/finance'
import { takeExport } from './build'
import { getProfile } from './profiles'

const RECORD = 'invoicing.export-schedule'
const LAST_DAY = { weekly: 7, monthly: 28 } as const // not-policy: days of the week, and a day every month has

export const scheduleFields = z.object({
  profileId: z.string().min(1).max(40), // not-policy: an id's length
  cadence: z.enum(['weekly', 'monthly']),
  onDay: z.number().int().min(1).max(LAST_DAY.monthly),
  sendAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), // not-policy: a 24-hour HH:MM
  periodRule: z.enum(['last-week', 'last-month']),
  sendTo: z.email().max(254), // not-policy: the longest email address
  onlyClosed: z.boolean(),
}).strict().refine(s => s.onDay <= LAST_DAY[s.cadence], { path: ['onDay'], message: 'invoicing.schedule.day' })

export interface ScheduleRow {
  id: string
  profile_id: string
  cadence: 'weekly' | 'monthly'
  on_day: number
  send_at: string
  period_rule: 'last-week' | 'last-month'
  next_due_at: number | null
  send_to: string
  only_closed: number
  paused_at: number | null
  created_by: string | null
}

const slotOf = (row: Pick<ScheduleRow, 'cadence' | 'on_day' | 'send_at'>): Slot => ({ cadence: row.cadence, onDay: row.on_day, sendAt: row.send_at })
const nextAfter = async (row: Pick<ScheduleRow, 'cadence' | 'on_day' | 'send_at'>, after: number) => nextSlot(slotOf(row), after, { timeZone: await theatreTimeZone(), yearEnd: '', seasonEnds: [] })

const WHOLE_PERIODS = 'invoicing.refusals.schedule.whole-periods'

/** Ruling 22 (INV-W3): a range of whole periods sent open could miss a posting filed into it later, so it always waits. */
const mustWait = (range: { from: string, to: string }) => isWholePeriods(range.from, range.to)

async function scheduleById(id: string): Promise<ScheduleRow> {
  return await first<ScheduleRow>('SELECT * FROM invoicing_export_schedules WHERE id = ?', id) ?? refuse('invoicing.schedule.not-found', 'There is no such schedule.', { status: 404 })
}

/** Makes a schedule for a profile (IE-30). */
export async function createSchedule(unit: UnitView, actor: Actor, input: z.infer<typeof scheduleFields>): Promise<{ id: string }> {
  const profile = await getProfile(input.profileId)
  if (profile.archivedAt !== null) refuse('invoicing.profile.archived', 'That export profile is archived. Restore it to schedule it.', { status: 409 })
  const id = newId('ivh')
  const at = nowMs()
  const row = { cadence: input.cadence, on_day: input.onDay, send_at: input.sendAt }
  const firstDue = await nextAfter(row, at)
  if (!input.onlyClosed && await mustWait(lastPeriod(input.periodRule, localDateOf(firstDue ?? at, await theatreTimeZone()), await weekStart())))
    refuse('invoicing.schedule.whole-periods', WHOLE_PERIODS, { status: 422, fields: { onlyClosed: WHOLE_PERIODS }, remedy: 'invoicing.refusals.schedule.whole-periods-remedy' })
  unit.add({
    sql: `INSERT INTO invoicing_export_schedules (id, profile_id, cadence, on_day, send_at, period_rule, next_due_at, send_to, only_closed, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, profile.id, input.cadence, input.onDay, input.sendAt, input.periodRule, firstDue, input.sendTo, input.onlyClosed ? 1 : 0, actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: [RECORD, id], detail: { profileId: profile.id, cadence: input.cadence, periodRule: input.periodRule, onlyClosed: input.onlyClosed } })
  return { id }
}

/** Pauses, resumes (from the next slot after now) or deletes a schedule; its past runs stay. */
export async function actOnSchedule(unit: UnitView, id: string, action: 'pause' | 'resume' | 'delete'): Promise<void> {
  const row = await scheduleById(id)
  const at = nowMs()
  if (action === 'delete') unit.add({ sql: 'DELETE FROM invoicing_export_schedules WHERE id = ?', params: [id] }).expect(1)
  else if (action === 'pause') unit.add({ sql: 'UPDATE invoicing_export_schedules SET paused_at = ?, updated_at = ? WHERE id = ? AND paused_at IS NULL', params: [at, at, id] }).expect(1, { code: 'invoicing.schedule.paused', reason: 'This schedule is already paused.' })
  else unit.add({ sql: 'UPDATE invoicing_export_schedules SET paused_at = NULL, next_due_at = ?, updated_at = ? WHERE id = ? AND paused_at IS NOT NULL', params: [await nextAfter(row, at), at, id] }).expect(1, { code: 'invoicing.schedule.running', reason: 'This schedule is not paused.' })
  unit.audit({ action: action === 'delete' ? 'delete' : 'state', record: [RECORD, id], detail: { action } })
}

/** The schedules, newest first, with their profile's name. */
export async function listSchedules() {
  const rows = await all<ScheduleRow & { profile_name: string }>(
    'SELECT s.*, p.name AS profile_name FROM invoicing_export_schedules s JOIN invoicing_export_profiles p ON p.id = s.profile_id ORDER BY s.created_at DESC, s.id DESC')
  return rows.map(r => ({ id: r.id, profileId: r.profile_id, profileName: r.profile_name, cadence: r.cadence, onDay: r.on_day, sendAt: r.send_at, periodRule: r.period_rule, sendTo: r.send_to, onlyClosed: r.only_closed === 1, paused: r.paused_at !== null, nextDueAt: r.paused_at === null ? r.next_due_at : null }))
}

/** Whether the schedule's maker may still take exports: export.take and the ledger view, as they hold them now. */
async function makerMay(row: ScheduleRow): Promise<boolean> {
  if (!row.created_by) return false
  // Judged on their grants as they stand, as core judges a holder: no sign-in to be strong or fresh.
  const maker: Actor = { kind: 'person', accountId: row.created_by, assurance: 'strong', reassertedAt: nowMs() }
  return (await can(maker, 'invoicing.export.take')).allowed && (await can(maker, 'finance.ledger.view')).allowed
}

/** The task: each schedule whose slot has come, sent once when its range may go (E-12). */
export async function runDueSchedules(): Promise<void> {
  const due = await all<ScheduleRow>('SELECT * FROM invoicing_export_schedules WHERE paused_at IS NULL AND next_due_at <= ? ORDER BY next_due_at', nowMs())
  for (const row of due) {
    try {
      await sendDue(row)
    }
    catch (error) {
      log.warn('invoicing.schedule.failed', { scheduleId: row.id, error: String(error) })
    }
  }
}

/** Sends one schedule's due slot, or leaves it due while its range is open, or pauses it for a maker who may no longer export. */
export async function sendDue(row: ScheduleRow): Promise<'sent' | 'waiting' | 'paused'> {
  const dueAt = row.next_due_at!
  const { from, to } = lastPeriod(row.period_rule, localDateOf(dueAt, await theatreTimeZone()), await weekStart())
  const closed = await rangeClosed(from, to)
  if (!closed && (row.only_closed || await mustWait({ from, to }))) return 'waiting'
  const unit = createUnit()
  const view = unit.view()
  const at = nowMs()
  if (!(await makerMay(row))) {
    view.add({ sql: 'UPDATE invoicing_export_schedules SET paused_at = ?, updated_at = ? WHERE id = ? AND paused_at IS NULL', params: [at, at, row.id] }).expect(1)
    view.audit({ action: 'state', record: [RECORD, row.id], detail: { action: 'pause', reason: 'maker-may-not-export' } })
    await unit.commit()
    return 'paused'
  }
  view.add({ sql: 'UPDATE invoicing_export_schedules SET next_due_at = ?, updated_at = ? WHERE id = ? AND next_due_at = ? AND paused_at IS NULL', params: [await nextAfter(row, dueAt), at, row.id, dueAt] })
    .expect(1, { code: 'invoicing.schedule.taken', reason: 'This slot was sent a moment ago.' })
  const { run } = await takeExport(view, { profileId: row.profile_id, from, to, by: row.created_by, schedule: { id: row.id } })
  const profile = await getProfile(row.profile_id)
  await notifyAddress(view, 'invoicing.export-scheduled', {
    address: row.send_to,
    variables: { profile: profile.name, from: await dayInLanguage(from), to: await dayInLanguage(to), link: await siteUrl(fileUrl(run.fileId!)) },
    dedupeKey: `invoicing:schedule:${row.id}:${dueAt}`,
    record: ['invoicing.export-profile', row.profile_id],
  })
  await unit.commit()
  return 'sent'
}
