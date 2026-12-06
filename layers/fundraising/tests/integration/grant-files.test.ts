// Files attached to a grant application (FR-49): the funder's guidance, the bid, the award letter. A
// manager uploads and removes them; whoever may see the application may read them; never public (GR7).
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock } from '#kit'
import { call, deliver, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import defaultFund from '../../server/listeners/default-fund'
import access from '../../server/contributions/core.file-access/grant'
import sweep from '../../server/tasks/sweep-retention'
import listPost from '../../server/api/fundraising/grants/index.post'
import oneGet from '../../server/api/fundraising/grants/[id]/index.get'
import filesPost from '../../server/api/fundraising/grants/[id]/files/index.post'
import fileDelete from '../../server/api/fundraising/grants/[id]/files/[fileId].delete'
import fileRestore from '../../../core/server/api/core/files/[id]/restore.post'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const handle = server({
  'POST /api/fundraising/grants': listPost,
  'GET /api/fundraising/grants/:id': oneGet,
  'POST /api/fundraising/grants/:id/files': filesPost,
  'DELETE /api/fundraising/grants/:id/files/:fileId': fileDelete,
  'POST /api/core/files/:id/restore': fileRestore,
})
const lead = person(['fundraising.grant.manage'])
const committee = person(['fundraising.grant.view'])
const stranger = person([])
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF')

async function req<T = any>(method: string, path: string, body?: unknown, actor = lead): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function upload(grantId: string, actor = lead): Promise<{ status: number, body: any }> {
  const headers = { 'content-type': 'application/octet-stream', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('req') }
  const response = await handle(new Request(`http://test/api/fundraising/grants/${grantId}/files?name=letter.pdf`, { method: 'POST', headers, body: PDF }))
  return { status: response.status, body: await response.json() }
}
async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

let grant = ''
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  const fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  const writer = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Ola Writer', 'invite', ?, ?)").bind(writer, NOV_29, NOV_29).run()
  grant = (await req('POST', '/api/fundraising/grants', { title: 'New lighting desk', funderName: 'Arts Trust', contactName: null, contactEmail: null, fundId: fund, productionId: null, leadId: writer, deadlineAt: null })).body.grantId
})

describe('FR-49: files on a grant application', () => {
  it('takes a file from a manager only, checks it, and lists it on the application', async () => {
    expect((await upload(grant, committee)).status).toBe(403)
    const made = await upload(grant)
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    expect(made.body.state).toBe('pending')
    await deliver()
    const files = (await req('GET', `/api/fundraising/grants/${grant}`, undefined, committee)).body.files
    expect(files).toEqual([{ id: made.body.id, name: 'letter.pdf', state: 'ready', mediaType: 'application/pdf' }])
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.grant' AND record_id = ? AND detail LIKE '%fileAdded%'", grant)).toHaveLength(1)
  })

  it('lets whoever may see the application read its files, and nobody else', async () => {
    const file = { id: 'fil_x', slot: 'fundraising.grant-file' }
    expect(await inContext(() => access.canRead(committee, { type: 'fundraising.grant', id: grant }, file))).toBe(true)
    expect(await inContext(() => access.canRead(stranger, { type: 'fundraising.grant', id: grant }, file))).toBe(false)
  })

  it('removes a file, for a manager only', async () => {
    const id = (await upload(grant)).body.id
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/${id}`, {}, committee)).status).toBe(403)
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/fil_missing`, {})).status).toBe(404)
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/${id}`, {})).status).toBe(200)
    expect((await req('GET', `/api/fundraising/grants/${grant}`)).body.files.map((f: { id: string }) => f.id)).not.toContain(id)
  })

  it('puts a removed file back through the kit\'s restore route, for a manager only (finding 18)', async () => {
    const id = (await upload(grant)).body.id
    await deliver()
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/${id}`, {})).status).toBe(200)
    expect((await req('POST', `/api/core/files/${id}/restore`, {}, committee)).status).toBe(403)
    const restored = await req('POST', `/api/core/files/${id}/restore`, {})
    expect(restored.status, JSON.stringify(restored.body)).toBe(200)
    expect((await req('GET', `/api/fundraising/grants/${grant}`)).body.files).toContainEqual({ id, name: 'letter.pdf', state: 'ready', mediaType: 'application/pdf' })
    expect((await req('POST', `/api/core/files/${id}/restore`, {})).status).toBe(404)
  })

  it('cannot put back a file removed before it was checked, nor one whose restore period has passed', async () => {
    const unchecked = (await upload(grant)).body.id
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/${unchecked}`, {})).status).toBe(200)
    await deliver()
    expect((await req('POST', `/api/core/files/${unchecked}/restore`, {})).status).toBe(404)
    const old = (await upload(grant)).body.id
    await deliver()
    expect((await req('DELETE', `/api/fundraising/grants/${grant}/files/${old}`, {})).status).toBe(200)
    setClock(nowMs() + 400 * 86_400_000) // not-policy: well past any restore period
    try {
      expect((await req('POST', `/api/core/files/${old}/restore`, {})).status).toBe(410)
    }
    finally {
      setClock(NOV_29)
    }
  })

  it('removes the files of a finished application once its retention has passed', async () => {
    const id = (await upload(grant)).body.id
    await deliver()
    await env.DB.prepare("UPDATE fundraising_grant_applications SET state = 'withdrawn', reason = 'Funder closed the scheme.', ended_on = '2015-01-01' WHERE id = ?").bind(grant).run()
    await commit(unit => sweep(unit))
    expect(await rows("SELECT 1 FROM core_files WHERE owner_id = ? AND state <> 'deleted'", grant)).toHaveLength(0)
    expect((await rows<{ state: string }>('SELECT state FROM core_files WHERE id = ?', id))[0]!.state).toBe('deleted')
  })
})
