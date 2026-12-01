// REP-14 to REP-16: a schedule runs its report on a cadence as its owner, claims each slot once (S2),
// skips missed slots (S3), emails headline figures to recipients checked at sending (S5, S8), and
// pauses when its owner loses the report (S6) or after three failures (S7). Erasure and merge keep them right (REP-28).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, moveAccountColumn, newId, setClock, type Actor } from '#kit'
import { setAccessProvider } from '#kit/access'
import { resetRateLimits } from '#kit/ratelimit'
import makeSchedule from '../../server/api/reports/schedules/index.post'
import listSchedules from '../../server/api/reports/schedules/index.get'
import changeSchedule from '../../server/api/reports/schedules/[id].patch'
import { afterScheduledRun, runDueSchedules } from '../../server/schedules'
import { eraseAccount } from '../../../core/server/identity/erasure'
import schedulesHealth from '../../server/contributions/core.health-check/schedules'
import runResolver from '../../server/contributions/core.record-resolver/run'
import definitionResolver from '../../server/contributions/core.record-resolver/definition'
import scheduleResolver from '../../server/contributions/core.record-resolver/schedule'
import { call, deliver, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready, type House } from '../../../box-office/tests/integration/stage'

const handle = server({
  'POST /api/reports/schedules': makeSchedule,
  'GET /api/reports/schedules': listSchedules,
  'PATCH /api/reports/schedules/:id': changeSchedule,
})
const SALES = 'box-office.sales-and-attendance'
const READS = ['reports.report.view', 'box-office.report.view']
const manager = person([...READS, 'reports.schedule.manage'])
const reader = person(READS)
const outsider = person(['reports.report.view'])
// A job reads as the schedule's owner; here their grants come from the actor the test made.
const known = new Map<string, Actor>([manager, reader, outsider].map(a => [a.accountId!, a]))
let h: House

const send = async (method: string, path: string, actor: Actor, body?: unknown) => {
  const response = await call(handle, method, path, { actor, body })
  return { status: response.status, body: await response.json() as any }
}
const weekly = (recipients: string[], extra: Record<string, unknown> = {}) => ({ report: SALES, scope: `production:${h.productionId}`, cadence: 'weekly', onDay: 1, sendAt: '07:00', periodRule: 'scope', recipients, ...extra })
const make = async (actor: Actor, recipients: string[]) => {
  const made = await send('POST', '/api/reports/schedules', actor, weekly(recipients))
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  return made.body.id as string
}
const schedule = async (id: string) => (await rows<{ state: string, paused_reason: string | null, next_due_at: number | null, failures: number, owner_id: string }>('SELECT state, paused_reason, next_due_at, failures, owner_id FROM reports_schedules WHERE id = ?', id))[0]!
const tick = () => inContext(() => runDueSchedules(), { kind: 'job' })
const sent = async (type: string, accountId: string) => (await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = ? AND account_id = ?', type, accountId))[0]!.n
const MONDAY_23 = Date.UTC(2026, 10, 23, 7)
const events = async (name: string, recordId: string) => (await rows<{ n: number }>('SELECT count(*) AS n FROM core_events WHERE name = ? AND record_id = ?', name, recordId))[0]!.n

beforeAll(async () => {
  setAccessProvider({ ...testAccess, grants: async actor => known.get(actor.accountId ?? '')?.grants ?? actor.grants ?? [] })
  setClock(NOV_16)
  await ready()
  await setModule('reports', true)
  h = await house(40, { startsAt: Date.UTC(2026, 10, 20, 19, 30) })
})
beforeEach(() => {
  setClock(NOV_16)
  resetRateLimits()
})
afterAll(() => setAccessProvider(testAccess))

describe('making a schedule (S1)', () => {
  it('lets a reader schedule to themselves alone, starting at the next slot', async () => {
    const id = await make(reader, [reader.accountId!])
    expect(await schedule(id)).toMatchObject({ state: 'active', next_due_at: MONDAY_23, owner_id: reader.accountId })
    const others = await send('POST', '/api/reports/schedules', reader, weekly([reader.accountId!, manager.accountId!]))
    expect(others.body).toMatchObject({ code: 'reports.schedule.others' })
  })
  it('checks the person asking by their own grants, as they stand now', async () => {
    const visitor = person(READS)
    expect((await send('POST', '/api/reports/schedules', visitor, weekly([visitor.accountId!]))).status).toBe(200)
  })
  it('lets a manager send to others who may see the report, and refuses someone who may not', async () => {
    await make(manager, [manager.accountId!, reader.accountId!])
    const refused = await send('POST', '/api/reports/schedules', manager, weekly([outsider.accountId!]))
    expect(refused.body).toMatchObject({ code: 'reports.schedule.recipient' })
  })
  it('needs a fixed record and a day that fits the cadence', async () => {
    expect((await send('POST', '/api/reports/schedules', reader, weekly([reader.accountId!], { scope: null }))).body).toMatchObject({ code: 'reports.schedule.no-scope' })
    expect((await send('POST', '/api/reports/schedules', reader, weekly([reader.accountId!], { onDay: 9 }))).body).toMatchObject({ code: 'reports.schedule.day' })
    expect((await send('POST', '/api/reports/schedules', reader, weekly([reader.accountId!], { cadence: 'committee-year-end', onDay: null }))).status).toBe(200)
  })
  it('keeps to reports.schedules.per-owner', async () => {
    const owner = person(READS)
    known.set(owner.accountId!, owner)
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'reports.schedules.per-owner', 1, { reason: 'test' })
      await unit.commit()
    })
    try {
      await make(owner, [owner.accountId!])
      expect((await send('POST', '/api/reports/schedules', owner, weekly([owner.accountId!]))).body).toMatchObject({ code: 'reports.schedule.limit' })
    }
    finally {
      await inContext(async () => {
        const unit = createUnit()
        await changeSetting(unit.view(), 'reports.schedules.per-owner', 10, { reason: 'test' })
        await unit.commit()
      })
    }
  })
})

describe('running and sending', () => {
  it('claims a slot once under two ticks at once, then moves to the next slot (S2)', async () => {
    const id = await make(manager, [manager.accountId!, reader.accountId!])
    setClock(MONDAY_23 + 60_000)
    await Promise.all([tick(), tick()])
    expect(await rows('SELECT count(*) AS n FROM reports_runs WHERE schedule_id = ?', id)).toEqual([{ n: 1 }])
    expect((await schedule(id)).next_due_at).toBe(Date.UTC(2026, 10, 30, 7))
  })
  it('runs a slot missed long ago once, for now, and never catches up (S3)', async () => {
    const id = await make(manager, [manager.accountId!])
    setClock(Date.UTC(2027, 0, 13, 12))
    await tick()
    await tick()
    expect(await rows('SELECT count(*) AS n FROM reports_runs WHERE schedule_id = ?', id)).toEqual([{ n: 1 }])
    expect((await schedule(id)).next_due_at).toBe(Date.UTC(2027, 0, 18, 7))
  })
  it('emails headline figures and a link to each recipient who may see them, and tells the owner once of one who may not (S5, S8)', async () => {
    const owner = person([...READS, 'reports.schedule.manage'])
    const leaver = person(READS)
    known.set(owner.accountId!, owner).set(leaver.accountId!, leaver)
    const id = await make(owner, [owner.accountId!, leaver.accountId!])
    known.set(leaver.accountId!, { ...leaver, grants: [] })
    setClock(MONDAY_23 + 60_000)
    await tick()
    await deliver()
    expect(await sent('reports.scheduled-sent', owner.accountId!)).toBe(1)
    expect(await sent('reports.scheduled-sent', leaver.accountId!)).toBe(0)
    expect(await sent('reports.recipient-skipped', owner.accountId!)).toBe(1)
    expect(await sent('reports.run-ready', owner.accountId!)).toBe(0)
    const [note] = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ?', 'reports.scheduled-sent', owner.accountId)
    const payload = JSON.parse(note!.payload)
    expect(JSON.stringify(payload)).toContain('Capacity: 40')
    const [run] = await rows<{ id: string }>('SELECT id FROM reports_runs WHERE schedule_id = ?', id)
    expect(await events('reports.run.finished', run!.id)).toBe(1)
    expect((await rows<{ skipped_at: number | null }>('SELECT skipped_at FROM reports_schedule_recipients WHERE schedule_id = ? AND account_id = ?', id, leaver.accountId))[0]!.skipped_at).not.toBeNull()
  })
  it('pauses when its owner can no longer see the report, telling them and the managers (S6)', async () => {
    const owner = person(READS)
    known.set(owner.accountId!, owner)
    const id = await make(owner, [owner.accountId!])
    known.set(owner.accountId!, { ...owner, grants: [] })
    setClock(MONDAY_23 + 60_000)
    await tick()
    expect(await schedule(id)).toMatchObject({ state: 'paused', paused_reason: 'owner-lost-ability', next_due_at: null })
    expect(await sent('reports.schedule-paused', owner.accountId!)).toBe(1)
    const resumed = await send('PATCH', `/api/reports/schedules/${id}`, manager, { action: 'resume' })
    expect(resumed.body).toMatchObject({ code: 'reports.schedule.owner-cannot-read' })
    expect((await send('PATCH', `/api/reports/schedules/${id}`, manager, { action: 'take-over' })).status).toBe(200)
    expect((await send('PATCH', `/api/reports/schedules/${id}`, manager, { action: 'resume' })).status).toBe(200)
    expect(await schedule(id)).toMatchObject({ state: 'active', owner_id: manager.accountId, next_due_at: Date.UTC(2026, 10, 30, 7) })
  })
  it('pauses after three failed runs in a row (S7)', async () => {
    const id = await make(reader, [reader.accountId!])
    for (let i = 0; i < 3; i++) {
      const runId = newId('rpr')
      await rows("INSERT INTO reports_runs (id, report_key, schedule_id, question, requested_by, state, unavailable, failure, created_at) VALUES (?, ?, ?, '{}', ?, 'failed', '[]', 'reports.run.failed', ?)", runId, SALES, id, reader.accountId, NOV_16)
      await inContext(() => afterScheduledRun(runId), { kind: 'job' })
    }
    expect(await schedule(id)).toMatchObject({ state: 'paused', paused_reason: 'failed-three-times', failures: 3 })
    expect(await events('reports.schedule.paused', id)).toBe(1)
  })
})

describe('changing a schedule', () => {
  it('lets its owner pause, resume and end it, and nobody else', async () => {
    const id = await make(reader, [reader.accountId!])
    const stranger = person(READS)
    known.set(stranger.accountId!, stranger)
    expect((await send('PATCH', `/api/reports/schedules/${id}`, stranger, { action: 'pause' })).status).toBe(403)
    expect((await send('PATCH', `/api/reports/schedules/${id}`, reader, { action: 'pause' })).status).toBe(200)
    expect(await schedule(id)).toMatchObject({ state: 'paused', paused_reason: 'by-person', next_due_at: null })
    expect(await events('reports.schedule.paused', id)).toBe(1)
    expect((await send('PATCH', `/api/reports/schedules/${id}`, reader, { action: 'resume' })).status).toBe(200)
    expect((await send('PATCH', `/api/reports/schedules/${id}`, reader, { action: 'end' })).status).toBe(200)
    expect((await schedule(id)).state).toBe('ended')
    expect((await send('PATCH', `/api/reports/schedules/${id}`, reader, { action: 'resume' })).status).toBe(409)
  })
  it('lists a person\'s own schedules, and every one for a manager', async () => {
    const mine = (await send('GET', '/api/reports/schedules', reader)).body
    expect(mine.mayManageAll).toBe(false)
    expect(mine.schedules.every((s: { owner: { me: boolean } }) => s.owner.me)).toBe(true)
    const all = (await send('GET', '/api/reports/schedules', manager)).body
    expect(all.schedules.length).toBeGreaterThan(mine.schedules.length)
    expect(all.schedules[0]).toMatchObject({ report: { id: SALES, name: { key: 'box-office.ready-made.sales-and-attendance' } } })
  })
})

describe('keeping an eye on schedules (REP-29)', () => {
  const health = () => inContext(() => schedulesHealth.check(), { kind: 'job' })
  it('warns while a schedule is paused by failures or a copy has waited over an hour, and is quiet otherwise', async () => {
    await rows("UPDATE reports_schedules SET state = 'ended' WHERE paused_reason = 'failed-three-times'")
    await rows("UPDATE reports_runs SET state = 'failed' WHERE state = 'queued'")
    expect(await health()).toMatchObject({ state: 'ok' })

    const waiting = newId('rpr')
    await rows("INSERT INTO reports_runs (id, report_key, question, requested_by, state, unavailable, created_at) VALUES (?, ?, '{}', ?, 'queued', '[]', ?)", waiting, SALES, reader.accountId, NOV_16 - 2 * 3_600_000)
    expect(await health()).toMatchObject({ state: 'warning', sentence: expect.stringContaining('1 copy') })
    await rows("UPDATE reports_runs SET state = 'failed' WHERE id = ?", waiting)

    const id = await make(reader, [reader.accountId!])
    await rows("UPDATE reports_schedules SET state = 'paused', paused_reason = 'failed-three-times' WHERE id = ?", id)
    expect(await health()).toMatchObject({ state: 'warning', sentence: expect.stringContaining('1 schedule') })
  })
})

describe('naming Reports\' records', () => {
  it('names a copy, a saved report and a schedule, each with its page', async () => {
    const id = await make(reader, [reader.accountId!])
    expect(await inContext(() => scheduleResolver.resolve(id))).toMatchObject({ to: '/console/reports/schedules', title: expect.any(String) })
    const runId = newId('rpr')
    await rows("INSERT INTO reports_runs (id, report_key, question, requested_by, state, unavailable, created_at) VALUES (?, ?, ?, ?, 'failed', '[]', ?)", runId, SALES, JSON.stringify({ name: { key: 'box-office.ready-made.sales-and-attendance' } }), reader.accountId, NOV_16)
    expect(await inContext(() => runResolver.resolve(runId))).toMatchObject({ to: `/console/reports/runs/${runId}`, title: 'Sales and attendance' })
    const definitionId = newId('rpd')
    await rows("INSERT INTO reports_definitions (id, name, made_by, columns, period_rule, scope_kind, rows_by, state, created_at, updated_at) VALUES (?, 'Our own', ?, '[]', 'last-month', 'none', 'month', 'active', ?, ?)", definitionId, reader.accountId, NOV_16, NOV_16)
    expect(await inContext(() => definitionResolver.resolve(definitionId))).toEqual({ title: 'Our own', to: `/console/reports/${definitionId}` })
    expect(await inContext(() => runResolver.resolve('rpr_missing'))).toBeNull()
  })
})

describe('erasing or merging a person (REP-28)', () => {
  const someone = async (name: string) => {
    const actor = person(READS)
    known.set(actor.accountId!, actor)
    await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', actor.accountId, name, NOV_16)
    return actor
  }

  it('takes the person off every schedule, pauses one left with nobody to send to, and tells its owner once', async () => {
    const owner = person([...READS, 'reports.schedule.manage'])
    known.set(owner.accountId!, owner)
    const leaving = await someone('Rae Leaving')
    const alone = await make(owner, [leaving.accountId!])
    const shared = await make(owner, [leaving.accountId!, reader.accountId!])
    await inContext(() => eraseAccount(leaving.accountId!))
    expect(await rows('SELECT count(*) AS n FROM reports_schedule_recipients WHERE account_id = ?', leaving.accountId)).toEqual([{ n: 0 }])
    expect(await schedule(alone)).toMatchObject({ state: 'paused', paused_reason: 'no-recipients', next_due_at: null })
    expect(await schedule(shared)).toMatchObject({ state: 'active', paused_reason: null })
    expect(await sent('reports.schedule-paused', owner.accountId!)).toBe(1)
    expect(await events('reports.schedule.paused', alone)).toBe(1)
  })

  it('pauses a schedule that finds nobody to send to with the same reason, not as if a person paused it', async () => {
    const id = await make(manager, [manager.accountId!])
    await rows('DELETE FROM reports_schedule_recipients WHERE schedule_id = ?', id)
    setClock(MONDAY_23 + 60_000)
    await tick()
    await deliver()
    expect(await schedule(id)).toMatchObject({ state: 'paused', paused_reason: 'no-recipients' })
  })

  it('moves a merged person to the survivor and sends to them once, even when both were on the schedule', async () => {
    const owner = person([...READS, 'reports.schedule.manage'])
    known.set(owner.accountId!, owner)
    const survivor = await someone('Sam Survivor')
    const merged = await someone('Sam Merged')
    const id = await make(owner, [survivor.accountId!, merged.accountId!])
    const mergeId = newId('mrg')
    await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?)', mergeId, survivor.accountId, merged.accountId, owner.accountId, NOV_16, NOV_16 + 30 * 86_400_000)
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivor.accountId, merged.accountId)
    await inContext(async () => {
      const unit = createUnit()
      moveAccountColumn(unit.view(), { mergeId, table: 'reports_schedule_recipients', column: 'account_id', survivorId: survivor.accountId!, mergedAccountId: merged.accountId! })
      await unit.commit()
    })
    expect(await rows('SELECT DISTINCT account_id FROM reports_schedule_recipients WHERE schedule_id = ?', id)).toEqual([{ account_id: survivor.accountId }])
    setClock(MONDAY_23 + 60_000)
    await tick()
    await deliver()
    expect(await sent('reports.scheduled-sent', survivor.accountId!)).toBe(1)
    const [listed] = (await send('GET', '/api/reports/schedules', owner)).body.schedules.filter((s: { id: string }) => s.id === id)
    expect(listed.recipients).toHaveLength(1)
  })
})
