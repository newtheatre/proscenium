// Grant applications (FR-49, FR-51; part 3, GR1 to GR7): from planned to the funder's answer, the
// reports an award owes, reminders sent once to the lead, overdue reports in a health check, closing
// only once nothing is owed, and the contact anonymised after the retention.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import reminders from '../../server/tasks/grant-reminders'
import sweep from '../../server/tasks/sweep-retention'
import overdue from '../../server/contributions/core.health-check/grant-reports'
import listGet from '../../server/api/fundraising/grants/index.get'
import listPost from '../../server/api/fundraising/grants/index.post'
import oneGet from '../../server/api/fundraising/grants/[id]/index.get'
import onePatch from '../../server/api/fundraising/grants/[id]/index.patch'
import reportPost from '../../server/api/fundraising/grants/[id]/reports/index.post'
import reportPatch from '../../server/api/fundraising/grants/[id]/reports/[reportId].patch'
import reportDelete from '../../server/api/fundraising/grants/[id]/reports/[reportId].delete'
import fundsGet from '../../server/api/fundraising/funds/index.get'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const DAY = 86_400_000 // not-policy: a day in milliseconds
const handle = server({
  'GET /api/fundraising/grants': listGet,
  'POST /api/fundraising/grants': listPost,
  'GET /api/fundraising/grants/:id': oneGet,
  'PATCH /api/fundraising/grants/:id': onePatch,
  'POST /api/fundraising/grants/:id/reports': reportPost,
  'PATCH /api/fundraising/grants/:id/reports/:reportId': reportPatch,
  'DELETE /api/fundraising/grants/:id/reports/:reportId': reportDelete,
  'GET /api/fundraising/funds': fundsGet,
})
const lead = person(['fundraising.grant.manage'])
const committee = person(['fundraising.grant.view'])
const treasurer = person(['fundraising.fund.manage'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = lead): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const stateOf = async (id: string) => (await rows<{ state: string }>('SELECT state FROM fundraising_grant_applications WHERE id = ?', id))[0]!.state
const told = (type: string) => rows<{ account_id: string }>('SELECT account_id FROM core_notifications WHERE type_key = ?', type)
const step = (id: string, body: Record<string, unknown>) => req('PATCH', `/api/fundraising/grants/${id}`, body)

let fund = ''
let writer = ''
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  writer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(writer, NOV_29, NOV_29).run()
})

const fields = (over: Record<string, unknown> = {}) => ({
  title: 'New lighting desk', funderName: 'Arts Trust', contactName: 'Kim Grant', contactEmail: 'Kim@Trust.example',
  fundId: fund, productionId: null, leadId: writer, deadlineAt: Date.UTC(2026, 11, 20, 17), ...over,
})

describe('FR-49: an application from planned to the decision', () => {
  it('records an opportunity as planned, for managers only, and keeps it private', async () => {
    expect((await req('POST', '/api/fundraising/grants', fields(), committee)).status).toBe(403)
    expect((await req('POST', '/api/fundraising/grants', fields({ fundId: 'gfd_missing' }))).status).toBe(404)
    const made = await req('POST', '/api/fundraising/grants', fields())
    expect(made.status).toBe(200)
    const read = await req('GET', `/api/fundraising/grants/${made.body.grantId}`, undefined, committee)
    expect(read.body.grant).toMatchObject({ state: 'planned', funderName: 'Arts Trust', contactEmail: 'kim@trust.example', leadName: 'Ola Writer', receivedMinor: 0, currency: 'GBP' })
    expect(read.body.canManage).toBe(false)
    expect((await req('GET', '/api/fundraising/grants', undefined, committee)).body.grants.map((g: { id: string }) => g.id)).toContain(made.body.grantId)
  })

  it('moves through drafting, submitted and awarded, and announces the award for Budgets', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields())).body.grantId
    expect((await step(id, { step: 'award', awardedMinor: 500000, decidedOn: '2026-11-29', conditions: 'For the desk only.' })).body.code).toBe('fundraising.grant.wrong-state')
    expect((await step(id, { step: 'draft' })).status).toBe(200)
    expect((await step(id, { step: 'submit', askedMinor: 400000, submittedOn: '2026-11-30' })).body.code).toBe('fundraising.grant.date-ahead')
    expect((await step(id, { step: 'submit', askedMinor: 400000, submittedOn: '2026-11-29' })).status).toBe(200)
    expect((await step(id, { step: 'award', awardedMinor: 500000, decidedOn: '2026-11-28', conditions: 'For the desk only.' })).body.code).toBe('fundraising.grant.decided-first')
    // GR4: the award may be more than was asked.
    expect((await step(id, { step: 'award', awardedMinor: 500000, decidedOn: '2026-11-29', conditions: 'For the desk only.' })).status).toBe(200)
    expect((await req('GET', `/api/fundraising/grants/${id}`)).body.grant).toMatchObject({ state: 'awarded', askedMinor: 400000, awardedMinor: 500000, conditions: 'For the desk only.' })
    const events = await rows<{ payload: string }>("SELECT payload FROM core_events WHERE name = 'fundraising.grant.awarded' AND payload LIKE ?", `%${id}%`)
    expect(JSON.parse(events[0]!.payload)).toMatchObject({ applicationId: id, fundId: fund, productionId: null, awardedMinor: 500000 })
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.grant' AND record_id = ? AND action = 'state'", id)).toHaveLength(3)
  })

  it('declines, and withdraws with a reason, noting the funder was told once submitted (GR3)', async () => {
    const declined = (await req('POST', '/api/fundraising/grants', fields())).body.grantId
    await step(declined, { step: 'draft' })
    await step(declined, { step: 'submit', askedMinor: 100000, submittedOn: '2026-11-20' })
    expect((await step(declined, { step: 'decline', decidedOn: '2026-11-29' })).status).toBe(200)
    expect(await stateOf(declined)).toBe('declined')
    expect((await step(declined, { step: 'withdraw', reason: 'Too late', funderTold: false })).body.code).toBe('fundraising.grant.wrong-state')
    const submitted = (await req('POST', '/api/fundraising/grants', fields())).body.grantId
    await step(submitted, { step: 'draft' })
    await step(submitted, { step: 'submit', askedMinor: 100000, submittedOn: '2026-11-20' })
    expect((await step(submitted, { step: 'withdraw', reason: 'The project fell through', funderTold: false })).body.code).toBe('fundraising.grant.tell-funder')
    expect((await step(submitted, { step: 'withdraw', reason: 'The project fell through', funderTold: true })).status).toBe(200)
    expect((await req('GET', `/api/fundraising/grants/${submitted}`)).body.grant).toMatchObject({ state: 'withdrawn', reason: 'The project fell through', funderTold: true })
    expect((await step(submitted, fields({ title: 'Changed' }))).body.code).toBe('fundraising.grant.finished')
  })

  it('changes details while open, but not the fund once awarded', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields())).body.grantId
    expect((await step(id, fields({ title: 'Lighting desk and cables' }))).status).toBe(200)
    await step(id, { step: 'draft' })
    await step(id, { step: 'submit', askedMinor: 100000, submittedOn: '2026-11-20' })
    await step(id, { step: 'award', awardedMinor: 90000, decidedOn: '2026-11-29', conditions: 'Report by summer.' })
    const other = newId('gfd')
    await env.DB.prepare("INSERT INTO fundraising_funds (id, name, purpose, restricted, offered, state, is_default, sort, created_at, updated_at) VALUES (?, 'Building', 'The building', 1, 0, 'active', 0, 1, ?, ?)").bind(other, NOV_29, NOV_29).run()
    expect((await step(id, fields({ fundId: other }))).body.code).toBe('fundraising.grant.fund-fixed')
    expect((await step(id, fields({ contactName: 'Lee Grant' }))).status).toBe(200)
  })

  it('shows an award\'s conditions on the fund it is credited to, for those who spend it (GR4)', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields({ title: 'Wheelchair ramp', funderName: 'Access Trust' }))).body.grantId
    await step(id, { step: 'draft' })
    await step(id, { step: 'submit', askedMinor: 300000, submittedOn: '2026-11-20' })
    const conditionsOf = async () => (await req('GET', '/api/fundraising/funds', undefined, treasurer)).body.funds.find((f: { id: string }) => f.id === fund).conditions
    expect(await conditionsOf()).not.toContainEqual(expect.objectContaining({ grantId: id }))
    await step(id, { step: 'award', awardedMinor: 300000, decidedOn: '2026-11-29', conditions: 'Spent on the ramp by March.' })
    expect(await conditionsOf()).toContainEqual({ grantId: id, title: 'Wheelchair ramp', funderName: 'Access Trust', conditions: 'Spent on the ramp by March.' })
  })
})

describe('FR-51: reports a funder is owed, and closing', () => {
  it('adds reports to an award, marks them sent or waived, and closes only when none is due', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields({ title: 'Youth theatre' }))).body.grantId
    expect((await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'final', dueOn: '2027-06-30' })).body.code).toBe('fundraising.grant.not-awarded')
    await step(id, { step: 'draft' })
    await step(id, { step: 'submit', askedMinor: 300000, submittedOn: '2026-11-01' })
    await step(id, { step: 'award', awardedMinor: 300000, decidedOn: '2026-11-15', conditions: 'Workshops for under 18s.' })
    const interim = (await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'interim', dueOn: '2027-01-31' })).body.reportId
    const final = (await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'final', dueOn: '2027-06-30' })).body.reportId
    const spare = (await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'other', dueOn: '2027-03-01' })).body.reportId
    expect((await req('DELETE', `/api/fundraising/grants/${id}/reports/${spare}`, {})).status).toBe(200)
    expect((await step(id, { step: 'close', reason: 'Spent' })).body.code).toBe('fundraising.grant.reports-due')
    expect((await req('PATCH', `/api/fundraising/grants/${id}/reports/${interim}`, { step: 'send', sentOn: '2026-11-30', note: null })).body.code).toBe('fundraising.grant.date-ahead')
    expect((await req('PATCH', `/api/fundraising/grants/${id}/reports/${interim}`, { step: 'send', sentOn: '2026-11-29', note: 'Photos and numbers' })).status).toBe(200)
    expect((await req('DELETE', `/api/fundraising/grants/${id}/reports/${interim}`, {})).body.code).toBe('fundraising.grant.report-done')
    expect((await req('PATCH', `/api/fundraising/grants/${id}/reports/${final}`, { step: 'waive', note: '' })).status).toBe(422)
    expect((await req('PATCH', `/api/fundraising/grants/${id}/reports/${final}`, { step: 'waive', note: 'The funder said the interim will do.' })).status).toBe(200)
    // Nothing was received against the award, so closing short needs a reason.
    expect((await step(id, { step: 'close', reason: null })).body.code).toBe('fundraising.grant.short-reason')
    expect((await step(id, { step: 'close', reason: 'The funder paid the school directly.' })).status).toBe(200)
    const read = (await req('GET', `/api/fundraising/grants/${id}`)).body
    expect(read.grant.state).toBe('closed')
    expect(read.reports).toMatchObject([{ id: interim, state: 'sent', sentOn: '2026-11-29' }, { id: final, state: 'waived' }])
    expect(await rows('SELECT sent_by_id FROM fundraising_grant_reports WHERE id = ?', interim)).toEqual([{ sent_by_id: lead.accountId }])
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.grant.closed' AND payload LIKE ?", `%${id}%`)).toHaveLength(1)
  })
})

describe('GR1, GR6: reminders once to the lead, and overdue reports', () => {
  it('reminds of a deadline once within the notice, and of a report due, and warns when one is overdue', async () => {
    await env.DB.prepare('DELETE FROM fundraising_grant_reports').run()
    await env.DB.prepare("UPDATE fundraising_grant_applications SET state = 'withdrawn', reason = 'Tidy' WHERE state IN ('planned', 'drafting', 'submitted', 'awarded')").run()
    const id = (await req('POST', '/api/fundraising/grants', fields({ title: 'Seats', deadlineAt: Date.UTC(2027, 3, 1, 16) }))).body.grantId
    await commit(unit => reminders(unit))
    expect(await told('fundraising.grant-deadline')).toHaveLength(0)
    // Fourteen days before a deadline in British Summer Time.
    setClock(Date.UTC(2027, 2, 18, 17))
    await commit(unit => reminders(unit))
    await commit(unit => reminders(unit))
    expect(await told('fundraising.grant-deadline')).toEqual([{ account_id: writer }])
    await step(id, { step: 'draft' })
    await step(id, { step: 'submit', askedMinor: 100000, submittedOn: '2027-03-18' })
    await step(id, { step: 'award', awardedMinor: 100000, decidedOn: '2027-03-18', conditions: 'Seats only.' })
    await req('POST', `/api/fundraising/grants/${id}/reports`, { kind: 'financial', dueOn: '2027-04-10' })
    expect(await inContext(() => overdue.check())).toMatchObject({ state: 'ok' })
    setClock(Date.UTC(2027, 2, 27, 12))
    await commit(unit => reminders(unit))
    expect(await told('fundraising.grant-report-due')).toEqual([{ account_id: writer }])
    setClock(Date.UTC(2027, 3, 11, 12))
    await commit(unit => reminders(unit))
    expect(await told('fundraising.grant-report-due')).toHaveLength(1)
    expect(await inContext(() => overdue.check())).toMatchObject({ state: 'warning', sentence: expect.stringContaining('Seats') })
    expect((await req('GET', '/api/fundraising/grants')).body.reportsDue).toMatchObject([{ grantId: id, title: 'Seats', overdue: true }])
    setClock(NOV_29)
  })

  it('reminds of every deadline falling within the notice in one run', async () => {
    await env.DB.prepare("UPDATE fundraising_grant_applications SET state = 'withdrawn', reason = 'Tidy' WHERE state IN ('planned', 'drafting', 'submitted', 'awarded')").run()
    const ids: string[] = []
    for (let i = 0; i < 15; i++) ids.push((await req('POST', '/api/fundraising/grants', fields({ title: `Round ${i}`, deadlineAt: Date.UTC(2027, 3, 1, 16) }))).body.grantId)
    setClock(Date.UTC(2027, 2, 18, 17))
    await commit(unit => reminders(unit))
    setClock(NOV_29)
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.grant-deadline' AND subject_id IN (SELECT value FROM json_each(?))", JSON.stringify(ids))).toHaveLength(15)
  })
})

describe('Retention', () => {
  it('anonymises the contact of a finished application after the retention, keeping amounts and dates', async () => {
    const id = (await req('POST', '/api/fundraising/grants', fields({ title: 'Old roof' }))).body.grantId
    await step(id, { step: 'withdraw', reason: 'Not needed', funderTold: false })
    await commit(unit => sweep(unit))
    expect((await rows('SELECT contact_email FROM fundraising_grant_applications WHERE id = ?', id))[0]).toEqual({ contact_email: 'kim@trust.example' })
    setClock(NOV_29 + 2556 * DAY)
    await commit(unit => sweep(unit))
    expect((await rows('SELECT title, funder_name, contact_name, contact_email, ended_on FROM fundraising_grant_applications WHERE id = ?', id))[0])
      .toEqual({ title: 'Old roof', funder_name: 'Arts Trust', contact_name: null, contact_email: null, ended_on: '2026-11-29' })
    setClock(NOV_29)
  })
})
