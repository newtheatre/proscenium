// Scheduled exports (IE-30; rules E-12 and E-13, tests E-schedule-waits and E-schedule-link): a profile's
// file for last month, sent once its range is closed, as a link to the kept file and never the file.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, nowMs, setClock, type Actor } from '#kit'
import { setAccessProvider } from '#kit/access'
import { ensureSystemAccounts, postEntries } from '#modules/finance'
import { closePeriod } from '../../../finance/server/close'
import starterListener from '../../server/listeners/starter-profile'
import schedulesGet from '../../server/api/invoicing/exports/schedules.get'
import schedulesPost from '../../server/api/invoicing/exports/schedules.post'
import schedulePost from '../../server/api/invoicing/exports/schedules/[id].post'
import runsGet from '../../server/api/invoicing/exports/runs.get'
import fileAccess from '../../server/contributions/core.file-access/export-profile'
import { runDueSchedules } from '../../server/schedules'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'

const NOV_24 = Date.UTC(2026, 10, 24, 12)
const DEC_1_7AM = Date.UTC(2026, 11, 1, 7)
const JAN_1_7AM = Date.UTC(2027, 0, 1, 7)
const handle = server({
  'GET /api/invoicing/exports/schedules': schedulesGet,
  'POST /api/invoicing/exports/schedules': schedulesPost,
  'POST /api/invoicing/exports/schedules/:id': schedulePost,
  'GET /api/invoicing/exports/runs': runsGet,
})
const maker = person(['invoicing.export.manage', 'invoicing.export.take', 'finance.ledger.view'], { reassertedAt: NOV_24 })
// The task acts as the schedule's maker; here their grants come from the actor the test made.
const known = new Map<string, Actor>([[maker.accountId!, maker]])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const json = async (method: string, path: string, body?: unknown, actor = maker) => {
  const response = await call(handle, method, path, { actor: { ...actor, reassertedAt: nowMs() }, body })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const run = () => inContext(() => runDueSchedules(), { kind: 'job' })
const schedule = async (id: string) => (await rows<{ next_due_at: number | null, paused_at: number | null }>('SELECT next_due_at, paused_at FROM invoicing_export_schedules WHERE id = ?', id))[0]!
const runsOf = (id: string) => rows<{ from_on: string, to_on: string, closed: number, file_id: string | null }>('SELECT from_on, to_on, closed, file_id FROM invoicing_export_runs WHERE schedule_id = ? ORDER BY created_at', id)
const mailsOf = () => rows<{ address: string, payload: string }>("SELECT address, payload FROM core_notifications WHERE type_key = 'invoicing.export-scheduled' ORDER BY created_at")
let profileId: string

async function closeNovember() {
  const [november] = await rows<{ id: string }>("SELECT id FROM finance_periods WHERE starts_on = '2026-11-01'")
  await commit(unit => closePeriod(unit.view(), november!.id))
}

beforeAll(async () => {
  setClock(NOV_24)
  setAccessProvider({ ...testAccess, grants: async actor => known.get(actor.accountId ?? '')?.grants ?? actor.grants ?? [] })
  for (const id of ['finance', 'payments', 'tickets', 'invoicing']) await setModule(id, true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true }))
  await commit(async (unit) => {
    for (const id of ['payments', 'tickets', 'invoicing']) await ensureSystemAccounts(unit.view(), id)
  })
  await commit(unit => starterListener({ payload: { moduleId: 'invoicing' } } as never, unit.view()))
  profileId = (await rows<{ id: string }>('SELECT id FROM invoicing_export_profiles ORDER BY created_at LIMIT 1'))[0]!.id
  await commit(unit => postEntries(unit.view(), {
    key: 'sale-nov',
    source: { module: 'payments', type: 'payments.intent', id: 'sale-nov' },
    kind: 'sale',
    occurredAt: Date.UTC(2026, 10, 20, 12),
    entries: [{ account: { key: 'payments.bank' }, amountMinor: 1200 }, { account: { key: 'tickets.income' }, amountMinor: -1200, forModule: 'tickets' }],
  }))
})
afterAll(() => setAccessProvider(testAccess))

const monthly = { cadence: 'monthly', onDay: 1, sendAt: '07:00', periodRule: 'last-month', sendTo: 'finance@union.example', onlyClosed: true }

describe('a monthly schedule to the union (IE-30)', () => {
  it('is made by whoever may manage exports and see the ledger, from the next slot', async () => {
    expect((await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId }, person(['invoicing.export.manage']))).status).toBe(403)
    expect((await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId, cadence: 'weekly', onDay: 9 })).status).toBe(422)
    const made = await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(await schedule(made.body.id)).toEqual({ next_due_at: DEC_1_7AM, paused_at: null })
    const listed = (await json('GET', '/api/invoicing/exports/schedules', undefined, person(['invoicing.export.take']))).body
    expect(listed).toMatchObject({ canManage: false, schedules: [expect.objectContaining({ id: made.body.id, sendTo: 'finance@union.example', nextDueAt: DEC_1_7AM })] })
  })

  it('waits while the month is open, then sends once, a link to the kept file and no attachment (E-schedule-waits)', async () => {
    const { id } = (await json('GET', '/api/invoicing/exports/schedules')).body.schedules[0]
    setClock(DEC_1_7AM + 3_600_000)
    await run()
    expect(await runsOf(id)).toEqual([])
    expect(await mailsOf()).toEqual([])
    await closeNovember()
    await run()
    await run()
    const [taken] = await runsOf(id)
    expect(await runsOf(id)).toHaveLength(1)
    expect(taken).toMatchObject({ from_on: '2026-11-01', to_on: '2026-11-30', closed: 1 })
    const [file] = await rows<{ media: string, state: string, expires: number }>('SELECT media_type AS media, state, expires_at AS expires FROM core_files WHERE id = ?', taken!.file_id)
    expect(file).toMatchObject({ media: 'text/csv', state: 'ready' })
    expect(file!.expires).toBeGreaterThan(DEC_1_7AM + 399 * 86_400_000)
    const mails = await mailsOf()
    expect(mails).toHaveLength(1)
    expect(mails[0]!.address).toBe('finance@union.example')
    expect(JSON.parse(mails[0]!.payload)).toMatchObject({ link: `https://theatre.example/files/${taken!.file_id}`, from: '1 November 2026', to: '30 November 2026' })
    expect(await schedule(id)).toEqual({ next_due_at: JAN_1_7AM, paused_at: null })
    const listed = (await json('GET', `/api/invoicing/exports/runs?profileId=${profileId}`)).body.runs
    expect(listed[0]).toMatchObject({ scheduleId: id, fileUrl: `/files/${taken!.file_id}` })
  })

  it('opens the kept file only to someone who may take exports and see the ledger (E-schedule-link)', async () => {
    const record = { type: 'invoicing.export-profile', id: profileId }
    expect(await inContext(() => fileAccess.canRead(maker, record))).toBe(true)
    expect(await inContext(() => fileAccess.canRead(person(['invoicing.export.take']), record))).toBe(false)
    expect(await inContext(() => fileAccess.canRead({ kind: 'anonymous' } as Actor, record))).toBe(false)
  })

  it('refuses not waiting when the range is whole periods, which could miss a posting filed after it was sent (ruling 22, INV-W3)', async () => {
    const refused = await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId, onDay: 2, onlyClosed: false })
    expect(refused.status).toBe(422)
    expect(refused.body).toMatchObject({ code: 'invoicing.schedule.whole-periods', reason: 'invoicing.refusals.schedule.whole-periods', fields: { onlyClosed: 'invoicing.refusals.schedule.whole-periods' } })
  })

  it('waits for the close all the same on a schedule made before that refusal (ruling 22, INV-W3)', async () => {
    const at = nowMs()
    await rows(`INSERT INTO invoicing_export_schedules (id, profile_id, cadence, on_day, send_at, period_rule, next_due_at, send_to, only_closed, created_by, created_at, updated_at)
      VALUES ('ivh_old_open', ?, 'monthly', 3, '07:00', 'last-month', ?, 'finance@union.example', 0, ?, ?, ?)`, profileId, Date.UTC(2027, 0, 3, 7), maker.accountId, at, at)
    setClock(Date.UTC(2027, 0, 3, 8))
    await run()
    expect(await runsOf('ivh_old_open')).toEqual([])
    expect(await schedule('ivh_old_open')).toEqual({ next_due_at: Date.UTC(2027, 0, 3, 7), paused_at: null })
    await rows("DELETE FROM invoicing_export_schedules WHERE id = 'ivh_old_open'")
  })

  it('sends an open range when told not to wait, marked open, and pauses for a maker who may no longer export', async () => {
    setClock(Date.UTC(2027, 0, 4, 12))
    const made = await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId, cadence: 'weekly', onDay: 1, periodRule: 'last-week', onlyClosed: false })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const due = (await schedule(made.body.id)).next_due_at!
    // December and January are open: the week before is sent on the day, its file says so.
    setClock(due + 3_600_000)
    await run()
    const [open] = await runsOf(made.body.id)
    expect(open).toMatchObject({ closed: 0 })
    expect((await rows<{ title: string }>('SELECT title FROM core_files WHERE id = ?', open!.file_id))[0]!.title).toMatch(/-open\.csv$/)
    known.set(maker.accountId!, { ...maker, grants: [] })
    const next = (await schedule(made.body.id)).next_due_at!
    setClock(next + 3_600_000)
    await run()
    expect(await runsOf(made.body.id)).toHaveLength(1)
    expect((await schedule(made.body.id)).paused_at).not.toBeNull()
    known.set(maker.accountId!, maker)
    expect((await json('POST', `/api/invoicing/exports/schedules/${made.body.id}`, { action: 'resume' })).status).toBe(200)
    expect((await schedule(made.body.id)).paused_at).toBeNull()
    expect((await json('POST', `/api/invoicing/exports/schedules/${made.body.id}`, { action: 'delete' })).status).toBe(200)
    expect(await runsOf(made.body.id)).toHaveLength(1)
  })
})

describe('a weekly schedule and a late posting (ruling R3)', () => {
  const HOUR = 3_600_000 // not-policy: a test's hour
  const sale = (key: string, occurredAt: number) => commit(unit => postEntries(unit.view(), {
    key,
    source: { module: 'payments', type: 'payments.intent', id: key },
    kind: 'sale',
    occurredAt,
    entries: [{ account: { key: 'payments.bank' }, amountMinor: 500 }, { account: { key: 'tickets.income' }, amountMinor: -500, forModule: 'tickets' }],
  }))
  const rowsOf = async (id: string) => (await rows<{ rows: number }>('SELECT rows FROM invoicing_export_runs WHERE schedule_id = ? ORDER BY created_at', id)).map(r => r.rows)

  it('takes a posting dated into a week already sent in the next week\'s file, so it goes out once', async () => {
    setClock(Date.UTC(2027, 2, 3, 12))
    const made = await json('POST', '/api/invoicing/exports/schedules', { ...monthly, profileId, cadence: 'weekly', onDay: 1, periodRule: 'last-week', onlyClosed: false })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const first = (await schedule(made.body.id)).next_due_at!
    expect(first).toBe(Date.UTC(2027, 2, 8, 7))
    await sale('week-1', Date.UTC(2027, 2, 3, 12))
    setClock(first + HOUR)
    await run()
    const [one] = await rowsOf(made.body.id)
    expect(one).toBeGreaterThan(0)

    setClock(first + 2 * HOUR)
    await sale('week-1-late', Date.UTC(2027, 2, 5, 12))
    await sale('week-2', Date.UTC(2027, 2, 10, 12))
    setClock(first + 7 * 24 * HOUR + HOUR)
    await run()
    expect(await rowsOf(made.body.id)).toEqual([one, 2 * one!])
  })
})
