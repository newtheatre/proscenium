// GV-21 Policies tracked in the register: a policy document follows one of the site's policy pages.
// Its versions are the page's versions rather than files; a sign-off records the version reviewed, and
// a change of wording makes a new version waiting for sign-off.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import documentsPost from '../../server/api/governance/documents/index.post'
import documentGet from '../../server/api/governance/documents/[id].get'
import versionsPost from '../../server/api/governance/documents/[id]/versions.post'
import signOffPost from '../../server/api/governance/documents/[id]/sign-off.post'
import policiesGet from '../../server/api/governance/documents/policies.get'
import reviews from '../../server/tasks/document-reviews'

const handle = server({
  'POST /api/governance/documents': documentsPost,
  'GET /api/governance/documents/:id': documentGet,
  'POST /api/governance/documents/:id/versions': versionsPost,
  'POST /api/governance/documents/:id/sign-off': signOffPost,
  'GET /api/governance/documents/policies': policiesGet,
})
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
let manager: ReturnType<typeof person>
let signer: ReturnType<typeof person>

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
async function req<T = any>(method: string, path: string, body?: object, actor = manager): Promise<{ status: number, body: T }> {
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
const follow = (policyId: string, kind = 'governance.policy') =>
  req('POST', '/api/governance/documents', { kind, title: 'Visiting the theatre', policyId, ownerAccountId: manager.accountId })
const detail = async (id: string) => (await req('GET', `/api/governance/documents/${id}`)).body

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  manager = person(['governance.document.manage', 'governance.document.sign-off', 'governance.document.view'], { accountId: await account('Manager') })
  signer = person(['governance.document.sign-off', 'governance.document.view'], { accountId: await account('Signer') })
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('policies tracked in the register (GV-21)', () => {
  it('offers the site\'s policy pages to follow', async () => {
    const r = await req('GET', '/api/governance/documents/policies')
    expect(r.status).toBe(200)
    expect(r.body.policies).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'visiting' })]))
    expect((await req('GET', '/api/governance/documents/policies', undefined, signer)).status).toBe(403)
  })

  it('starts with the page as it reads now as version 1, and takes no file', async () => {
    const id = (await follow('visiting')).body.id
    const { document, versions } = await detail(id)
    expect(document).toMatchObject({ policyId: 'visiting', latest: 1, current: null, state: 'draft' })
    expect(versions[0]).toMatchObject({ number: 1, fileId: null, policyVersion: { number: expect.any(Number), to: expect.stringMatching(/^\/policies\/visiting\/versions\/\d+$/) } })
    expect((await req('POST', `/api/governance/documents/${id}/versions`, { fileId: 'fil_x' })).body.code).toBe('governance.document.follows-policy')
  })

  it('refuses a page that does not exist, and a kind other than a policy', async () => {
    expect((await follow('nonsense')).body.code).toBe('governance.document.no-policy')
    expect((await follow('visiting', 'governance.constitution')).body.code).toBe('governance.document.not-a-policy')
  })

  it('records the version reviewed on sign-off, and a change of wording waits for sign-off', async () => {
    const id = (await follow('visiting')).body.id
    expect((await req('POST', `/api/governance/documents/${id}/sign-off`, { kind: 'approved', number: 1 }, signer)).status).toBe(200)
    expect((await detail(id)).document.state).toBe('current')
    const reviewed = await rows('SELECT v.policy_version_id AS pv FROM governance_sign_offs s JOIN governance_document_versions v ON v.id = s.version_id WHERE v.document_id = ?', id)
    expect(reviewed[0]!.pv).toMatch(/^pvn_/)

    await inContext(() => reviews())
    expect((await detail(id)).document.latest).toBe(1)
    await setting('core.visiting.latecomers', 'not-admitted')
    await inContext(() => reviews())
    await inContext(() => reviews())
    const after = await detail(id)
    expect(after.document).toMatchObject({ latest: 2, current: 1, state: 'current' })
    expect(after.versions[0].changeNote).toBe('The policy page\'s wording changed.')
    expect((await req('POST', `/api/governance/documents/${id}/sign-off`, { kind: 'approved', number: 2 }, signer)).status).toBe(200)
    expect((await detail(id)).document.current).toBe(2)
  })
})
