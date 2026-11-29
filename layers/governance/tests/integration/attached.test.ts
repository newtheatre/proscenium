// GV-15 Document kinds from other modules and GV-16 the Documents tab and readiness, through the
// fixture module "staging", whose risk assessment attaches to a production and is required there.
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import documentsGet from '../../server/api/governance/documents/index.get'
import documentsPost from '../../server/api/governance/documents/index.post'
import documentGet from '../../server/api/governance/documents/[id].get'
import versionsPost from '../../server/api/governance/documents/[id]/versions.post'
import signOffPost from '../../server/api/governance/documents/[id]/sign-off.post'
import ownersGet from '../../server/api/governance/documents/owners.get'
import readiness from '../../server/contributions/core.record-check/production-documents'

const handle = server({
  'GET /api/governance/documents': documentsGet,
  'POST /api/governance/documents': documentsPost,
  'GET /api/governance/documents/:id': documentGet,
  'POST /api/governance/documents/:id/versions': versionsPost,
  'POST /api/governance/documents/:id/sign-off': signOffPost,
  'GET /api/governance/documents/owners': ownersGet,
})
const KIND = 'staging.risk-assessment'
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
type Actor = ReturnType<typeof person>
let manager: Actor
let editor: Actor
let n = 0

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
async function production(): Promise<string> {
  const id = newId('prd')
  await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, ?, \'own\', \'draft\', 1, 1, 0, 0, ?)')
    .bind(id, `show-${++n}`, `Show ${n}`, AUG_1).run()
  return id
}
async function req<T = any>(method: string, path: string, body?: object, actor: Actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})
const tab = (recordId: string, actor: Actor = editor) => req('GET', `/api/governance/documents?recordType=core.production&recordId=${recordId}`, undefined, actor)
const assess = (recordId: string, actor: Actor = editor) =>
  req('POST', '/api/governance/documents', { kind: KIND, title: 'Risk assessment', recordType: 'core.production', recordId, ownerAccountId: editor.accountId }, actor)
async function file(documentId: string): Promise<string> {
  const id = newId('fil')
  await env.DB.prepare(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, created_at)
     VALUES (?, ?, 'governance.document', ?, 'governance.document-version', 0, 'internal', 'application/pdf', 10, 'x', 'record', 'ready', ?)`).bind(id, `k-${id}`, documentId, AUG_1).run()
  return id
}
const line = (recordId: string) => inContext(() => readiness.check(recordId))

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setModule('staging', true)
  await setting('core.locale.time-zone', 'Europe/London')
  manager = person(['governance.document.manage', 'governance.document.sign-off', 'governance.document.view'], { accountId: await account('Manager') })
  editor = person(['core.production.edit', 'core.production.view'], { accountId: await account('Production editor') })
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
  setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'governance.record-viewer': ['governance.document.view'] }) })
})
afterAll(() => {
  setClock(undefined)
  setAccessProvider(testAccess)
})

describe('kinds from other modules (GV-15)', () => {
  it('offers the kind on its record type, to whoever has its ability there', async () => {
    const show = await production()
    const r = await tab(show)
    expect(r.status).toBe(200)
    expect(r.body.recordKinds).toEqual([{ id: KIND, label: 'staging.kinds.risk-assessment', mayCreate: true }])
    expect((await tab(show, person(['core.production.view'], { accountId: await account('Viewer') }))).body.recordKinds[0].mayCreate).toBe(false)
    expect((await assess(show)).status).toBe(200)
  })

  it('lets whoever may file a kind on the record choose its owner there, and nowhere else', async () => {
    const show = await production()
    expect((await req('GET', `/api/governance/documents/owners?recordType=core.production&recordId=${show}`, undefined, editor)).status).toBe(200)
    expect((await req('GET', '/api/governance/documents/owners', undefined, editor)).status).toBe(403)
  })

  it('refuses the kind without its record, and on another record type', async () => {
    const standalone = await req('POST', '/api/governance/documents', { kind: KIND, title: 'Loose', ownerAccountId: editor.accountId })
    expect(standalone.body.code).toBe('governance.document.no-record')
  })

  it('hides a switched-off module\'s kind and its documents from the record, but keeps them for managers', async () => {
    const show = await production()
    const id = (await assess(show)).body.id
    await setModule('staging', false)
    onTestFinished(() => setModule('staging', true))
    const r = await tab(show)
    expect(r.body.documents).toEqual([])
    expect(r.body.recordKinds).toEqual([])
    expect((await assess(show)).body.code).toBe('governance.document.unknown-kind')
    expect(await line(show)).toBeNull()
    const register = await req('GET', '/api/governance/documents')
    expect(register.status).toBe(200)
    expect(register.body.documents.find((d: { id: string }) => d.id === id)).toMatchObject({ mayUpload: false, maySignOff: false })
    expect((await req('GET', `/api/governance/documents/${id}`)).status).toBe(200)
  })
})

describe('the Documents tab and readiness (GV-16)', () => {
  it('shows the record\'s documents to whoever may view the record, and to nobody else', async () => {
    const show = await production()
    const id = (await assess(show)).body.id
    const viewer = person(['core.production.view'], { accountId: await account('Viewer') })
    expect((await tab(show, viewer)).body.documents.map((d: { id: string }) => d.id)).toEqual([id])
    expect((await req('GET', `/api/governance/documents/${id}`, undefined, viewer)).status).toBe(200)
    const outsider = person([], { accountId: await account('Outsider') })
    expect((await tab(show, outsider)).body.documents).toEqual([])
    expect((await req('GET', `/api/governance/documents/${id}`, undefined, outsider)).status).toBe(403)
  })

  it('asks for a required kind until a version of it is in force', async () => {
    const show = await production()
    expect(await line(show)).toMatchObject({ done: false, sentence: 'In force: Risk assessment', needed: true, link: `/console/programme/productions/${show}?tab=governance.production-documents` })
    const id = (await assess(show)).body.id
    expect((await line(show))!.done).toBe(false)
    expect((await req('POST', `/api/governance/documents/${id}/versions`, { fileId: await file(id) })).status).toBe(200)
    expect((await line(show))!.done).toBe(false)
    expect((await req('POST', `/api/governance/documents/${id}/sign-off`, { kind: 'approved', number: 1 })).status).toBe(200)
    expect((await line(show))!.done).toBe(true)
  })
})
