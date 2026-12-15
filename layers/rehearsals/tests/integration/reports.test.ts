// Rehearsal reports (R1 to R3; I-20, I-21): one per call once it has started, each note naming a
// department; sending tells rehearsals.reports.send-to's people once; afterwards notes are additions only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, person, rows, server } from '../../../../tests/integration/helpers'
import readReport from '../../server/api/rehearsals/calls/[id]/report.get'
import saveReport from '../../server/api/rehearsals/calls/[id]/report.put'
import sendReport from '../../server/api/rehearsals/calls/[id]/report/send.post'
import doneNote from '../../server/api/rehearsals/report-notes/[id]/done.post'
import myActions from '../../server/api/rehearsals/me/actions.get'
import { NOV_24, at, code, env, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({
  'GET /api/rehearsals/calls/:id/report': readReport,
  'PUT /api/rehearsals/calls/:id/report': saveReport,
  'POST /api/rehearsals/calls/:id/report/send': sendReport,
  'POST /api/rehearsals/report-notes/:id/done': doneNote,
  'GET /api/rehearsals/me/actions': myActions,
})
const sm = manager()
async function m<T = any>(method: string, path: string, body?: unknown, actor = sm): Promise<{ status: number, body: T }> {
  const response = await call(more, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const told = (type: string) => rows<{ account_id: string, payload: string }>('SELECT account_id, payload FROM core_notifications WHERE type_key = ? ORDER BY account_id, created_at', type)
const department = async (slug: string) => (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = \'core.department\' AND slug = ?', slug))[0]!.id

/** A team member in a department, by the first position in it. */
async function crew(productionId: string, name: string, departmentSlug: string, lead = false): Promise<string> {
  const accountId = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(accountId, name, Date.now()).run()
  const [p] = await rows<{ id: string }>('SELECT p.id FROM productions_positions p JOIN core_terms t ON t.id = p.department_term_id WHERE t.slug = ? AND p.lead = ? AND p.archived_at IS NULL ORDER BY p.sort LIMIT 1', departmentSlug, lead ? 1 : 0)
  await env.DB.prepare('INSERT INTO productions_team_members (id, production_id, account_id, position_id, joined_on, created_at) VALUES (?, ?, ?, ?, \'2026-11-01\', ?)')
    .bind(newId('ptm'), productionId, accountId, p!.id, Date.now()).run()
  return accountId
}

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(() => setClock(undefined))

describe('rehearsal reports (R1 to R3)', () => {
  it('waits for the call to start, sends to the team without the cast once, and takes only additions afterwards', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const cast = await crew(productionId, 'Ann Actor', 'cast')
    const sparks = await crew(productionId, 'Lee Lights', 'lighting')
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title: 'Act 1', startsAt: at(0, 19), endsAt: at(0, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null,
      people: [{ accountId: cast, fromAt: null, untilAt: null }],
    }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    const lighting = await department('lighting')
    const body = { summary: 'A good first run.', notes: [{ departmentTermId: lighting, body: 'A torch for scene 2', isAction: true }] }

    const early = await m('PUT', `/api/rehearsals/calls/${callId}/report`, body)
    expect([early.status, code(early)]).toEqual([409, 'rehearsals.report.not-yet'])
    setClock(at(0, 23))
    expect(code(await m('PUT', `/api/rehearsals/calls/${callId}/report`, { ...body, notes: [{ departmentTermId: await kind(), body: 'Wrong list', isAction: false }] }))).toBe('rehearsals.report.department')
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/report`, body))
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/report`, { ...body, summary: 'A good first run, ended early.' }))
    const draft = ok(await m('GET', `/api/rehearsals/calls/${callId}/report`))
    expect(draft.report).toMatchObject({ state: 'draft', summary: 'A good first run, ended early.', notes: [{ department: 'Lighting', body: 'A torch for scene 2', isAction: true, done: false, addedAfterSend: false }] })
    expect(draft.recipients).toEqual(['Lee Lights'])
    expect(draft.departments).toContainEqual(expect.objectContaining({ label: 'Lighting' }))
    expect((await m('GET', `/api/rehearsals/calls/${callId}/report`, undefined, person(['rehearsals.schedule.read'], { accountId: cast }))).body.report).toBeNull()

    ok(await m('POST', `/api/rehearsals/calls/${callId}/report/send`, {}))
    expect(code(await m('POST', `/api/rehearsals/calls/${callId}/report/send`, {}))).toBe('rehearsals.report.sent')
    const sent = await told('rehearsals.report.sent')
    expect(sent.filter(r => [cast, sparks].includes(r.account_id)).map(r => r.account_id)).toEqual([sparks])
    expect(JSON.parse(sent.find(r => r.account_id === sparks)!.payload).report).toContain('A torch for scene 2 (action)')
    expect((await m('GET', `/api/rehearsals/calls/${callId}/report`, undefined, person(['rehearsals.schedule.read'], { accountId: cast }))).body.report).toMatchObject({ state: 'sent' })

    expect(code(await m('PUT', `/api/rehearsals/calls/${callId}/report`, { ...body, summary: 'Rewritten' }))).toBe('rehearsals.report.fixed')
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/report`, { summary: 'A good first run, ended early.', notes: [{ departmentTermId: lighting, body: 'Also a lantern', isAction: false }] }))
    const after = ok(await m('GET', `/api/rehearsals/calls/${callId}/report`))
    expect(after.report.notes.map((n: { body: string, addedAfterSend: boolean }) => [n.body, n.addedAfterSend])).toEqual([['A torch for scene 2', false], ['Also a lantern', true]])
    expect((await told('rehearsals.report.sent')).filter(r => r.account_id === sparks)).toHaveLength(2)

    const action = after.report.notes[0].id
    expect((await m('POST', `/api/rehearsals/report-notes/${action}/done`, {}, person([], { accountId: cast }))).status).toBe(403)
    ok(await m('POST', `/api/rehearsals/report-notes/${action}/done`, {}, person([], { accountId: sparks })))
    expect((await m('GET', `/api/rehearsals/calls/${callId}/report`)).body.report.notes[0]).toMatchObject({ done: true })
  })

  it('puts open actions on the leads\' home card: their own department, or every lead where a department has none', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const stage = await crew(productionId, 'Sam Stage', 'stage-management', true)
    const producer = await crew(productionId, 'Pat Producer', 'production', true)
    const sparks = await crew(productionId, 'Lee Lights', 'lighting')
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title: 'Act 2', startsAt: at(0, 19), endsAt: at(0, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null,
      people: [{ accountId: sparks, fromAt: null, untilAt: null }],
    }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    setClock(at(0, 23))
    ok(await m('PUT', `/api/rehearsals/calls/${callId}/report`, { summary: null, notes: [
      { departmentTermId: await department('lighting'), body: 'Focus the side light', isAction: true },
      { departmentTermId: await department('stage-management'), body: 'Spike the table', isAction: true },
      { departmentTermId: await department('stage-management'), body: 'Good pace', isAction: false },
    ] }))
    expect(ok(await m('GET', '/api/rehearsals/me/actions', undefined, person([], { accountId: stage }))).actions).toEqual([])
    ok(await m('POST', `/api/rehearsals/calls/${callId}/report/send`, {}))
    const seen = async (accountId: string) => ok(await m('GET', '/api/rehearsals/me/actions', undefined, person([], { accountId }))).actions.map((a: { body: string }) => a.body)
    expect(await seen(stage)).toEqual(['Focus the side light', 'Spike the table'])
    expect(await seen(producer)).toEqual(['Focus the side light'])
    expect(await seen(sparks)).toEqual([])
    const [first] = ok(await m('GET', '/api/rehearsals/me/actions', undefined, person([], { accountId: producer }))).actions
    expect(first).toMatchObject({ department: 'Lighting', call: 'Act 2' })
    ok(await m('POST', `/api/rehearsals/report-notes/${first.noteId}/done`, {}))
    expect(await seen(stage)).toEqual(['Spike the table'])
  })
})
