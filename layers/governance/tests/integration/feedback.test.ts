// Governance's feedback (GV-10, GV-11; test plan "Feedback"): a report sent from a staff screen with
// its context, the daily limit, the queue, and moves that never go back and never happen twice.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { policyContext } from '../../../core/server/policies/service'
import send from '../../server/api/governance/feedback/index.post'
import queue from '../../server/api/governance/feedback/index.get'
import triage from '../../server/api/governance/feedback/[id]/triage.post'

const handle = server({
  'POST /api/governance/feedback': send,
  'GET /api/governance/feedback': queue,
  'POST /api/governance/feedback/:id/triage': triage,
})
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
type Actor = ReturnType<typeof person>
let triager: Actor

async function someone(abilities: string[] = [], name = 'Someone'): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return person(abilities, { accountId: id })
}
async function req<T = any>(method: string, path: string, body: object | undefined, actor: Actor): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'user-agent': 'TestBrowser/1.0', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})
const report = (actor: Actor, fields: object = {}) => req('POST', '/api/governance/feedback', {
  kind: 'bug', body: 'The basket total is wrong', pagePath: '/live/box-office?performance=prf_1', shell: 'live', module: 'box-office',
  recentFailures: [{ method: 'POST', path: '/api/box-office/orders?x=1', status: 500, at: AUG_1 }], ...fields,
}, actor)

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  triager = await someone(['governance.feedback.triage'], 'Tia Triager')
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('sending (GV-10, F1)', () => {
  it('keeps the words with their context, the path without its query, and announces it without the words', async () => {
    const me = await someone([], 'Dee Duty')
    const sent = await report(me)
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    const [row] = await rows<{ page_path: string, user_agent: string, recent_failures: string, state: string }>('SELECT page_path, user_agent, recent_failures, state FROM governance_feedback WHERE id = ?', sent.body.id)
    expect(row).toMatchObject({ page_path: '/live/box-office', user_agent: 'TestBrowser/1.0', state: 'new' })
    expect(JSON.parse(row!.recent_failures)[0].path).toBe('/api/box-office/orders')
    const [event] = await rows<{ payload: string }>('SELECT payload FROM core_events WHERE name = \'governance.feedback.received\' AND record_id = ?', sent.body.id)
    const payload = JSON.parse(event!.payload)
    expect(payload).toMatchObject({ feedbackId: sent.body.id, kind: 'bug', shell: 'live', module: 'box-office' })
    expect(JSON.stringify(payload)).not.toMatch(/basket|TestBrowser|acc_|\/live/)
  })

  it('feedback-rate-limited: refuses the report after the day\'s limit, saying when to try again', async () => {
    await setting('governance.feedback.per-day', 3)
    const me = await someone()
    for (let i = 0; i < 3; i++) expect((await report(me)).status).toBe(200)
    const fourth = await report(me)
    expect(fourth.body.code).toBe('governance.feedback.limit')
    expect(fourth.body.remedy).toMatch(/Try again in 24 hours/)
    setClock(AUG_1 + 86_400_001)
    expect((await report(me)).status).toBe(200)
    await setting('governance.feedback.per-day', 10)
  })

  it('refuses a shell the theatre has not chosen', async () => {
    expect((await report(await someone(), { shell: 'members' })).body.code).toBe('governance.feedback.not-here')
  })
})

describe('triage (GV-11, F2)', () => {
  it('lists new reports first and moves one on once, never back to new', async () => {
    const me = await someone()
    const first = (await report(me, { body: 'First report' })).body.id
    const second = (await report(me, { body: 'Second report' })).body.id
    expect((await req('POST', `/api/governance/feedback/${first}/triage`, { to: 'acknowledged' }, triager)).status).toBe(200)
    const listed = (await req('GET', '/api/governance/feedback', undefined, triager)).body.reports as { id: string, state: string, handledBy: string | null, reporter: string }[]
    const ids = listed.map(r => r.id)
    expect(ids.indexOf(second)).toBeLessThan(ids.indexOf(first))
    expect(listed.find(r => r.id === first)).toMatchObject({ state: 'acknowledged', handledBy: 'Tia Triager', reporter: 'Someone' })
    expect((await req('POST', `/api/governance/feedback/${first}/triage`, { to: 'acknowledged' }, triager)).body.code).toBe('governance.feedback.moved')
    expect((await req('POST', `/api/governance/feedback/${first}/triage`, { to: 'new' }, triager)).status).not.toBe(200)
    expect((await req('POST', `/api/governance/feedback/${first}/triage`, { to: 'done', note: 'Fixed in the next release' }, triager)).status).toBe(200)
    const done = (await req('GET', '/api/governance/feedback', undefined, triager)).body.reports.find((r: { id: string }) => r.id === first)
    expect(done).toMatchObject({ state: 'done', triageNote: 'Fixed in the next release' })
  })

  it('forwards only with a link, and the second of two triagers is told it has moved', async () => {
    const id = (await report(await someone())).body.id
    expect((await req('POST', `/api/governance/feedback/${id}/triage`, { to: 'forwarded' }, triager)).body.code).toBe('governance.feedback.needs-link')
    expect((await req('POST', `/api/governance/feedback/${id}/triage`, { to: 'forwarded', forwardedRef: 'https://example.org/issues/1' }, triager)).status).toBe(200)
    const other = await someone(['governance.feedback.triage'])
    expect((await req('POST', `/api/governance/feedback/${id}/triage`, { to: 'acknowledged' }, other)).body.code).toBe('governance.feedback.moved')
  })

  it('keeps the queue to triagers, and audits reading it', async () => {
    const outsider = await someone()
    expect((await req('GET', '/api/governance/feedback', undefined, outsider)).status).toBe(403)
    await req('GET', '/api/governance/feedback', undefined, triager)
    expect((await rows('SELECT 1 FROM core_audit WHERE actor_account_id = ? AND action = \'read\'', triager.accountId)).length).toBeGreaterThan(0)
  })
})

describe('the privacy notice (data model, privacy record)', () => {
  it('lists the committee listing on the holder\'s agreement, and feedback for the period set', async () => {
    const rowsOf = (await inContext(() => policyContext())).tables['privacy-records']!.rows
    expect(rowsOf.find(r => r[0]!.includes('public committee page'))?.[2]).toBe('Your agreement, which you can take back at any time')
    expect(rowsOf.find(r => r[0]!.startsWith('Bug reports and ideas'))?.[3]).toBe('2 years')
  })
})
