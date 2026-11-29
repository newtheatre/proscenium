// Governance's register (GV-07 to GV-09; test plan "The register"): documents of a declared kind with
// one owner, numbered versions, sign-off by a second person, a review date that moves on and a state
// derived from it, retiring and publishing.
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { changeSetting, createUnit, newId, setAccessProvider, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { env, inContext, owner, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import documentsGet from '../../server/api/governance/documents/index.get'
import documentsPost from '../../server/api/governance/documents/index.post'
import documentGet from '../../server/api/governance/documents/[id].get'
import documentPatch from '../../server/api/governance/documents/[id].patch'
import versionsPost from '../../server/api/governance/documents/[id]/versions.post'
import signOffPost from '../../server/api/governance/documents/[id]/sign-off.post'
import retirePost from '../../server/api/governance/documents/[id]/retire.post'
import publishPost from '../../server/api/governance/documents/[id]/publish.post'
import ownersGet from '../../server/api/governance/documents/owners.get'
import fileAccess from '../../server/contributions/core.file-access/document'
import { requireDocument } from '../../server/register/documents'
import { uploadVersion } from '../../server/register/versions'
import reviews from '../../server/tasks/document-reviews'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'GET /api/governance/documents': documentsGet,
  'POST /api/governance/documents': documentsPost,
  'GET /api/governance/documents/:id': documentGet,
  'PATCH /api/governance/documents/:id': documentPatch,
  'POST /api/governance/documents/:id/versions': versionsPost,
  'POST /api/governance/documents/:id/sign-off': signOffPost,
  'POST /api/governance/documents/:id/retire': retirePost,
  'POST /api/governance/documents/:id/publish': publishPost,
  'GET /api/governance/documents/owners': ownersGet,
})
const COMMITTEE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage']
const REGISTER = ['governance.document.manage', 'governance.document.sign-off', 'governance.document.publish']
const AUG_1 = Date.parse('2026-08-01T11:00:00Z')
const SLOT = 'governance.document-version'

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, AUG_1).run()
  return id
}
type Actor = ReturnType<typeof person>
async function someone(abilities: string[] = [], name = 'Someone'): Promise<Actor> {
  return person(abilities, { accountId: await account(name) })
}
let manager: Actor
let signer: Actor
let ownerPostId: string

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

let n = 0
async function document(fields: object = {}): Promise<string> {
  const r = await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: `Policy ${++n}`, ownerPostId, ...fields })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
async function file(documentId: string): Promise<string> {
  const id = newId('fil')
  await env.DB.prepare(
    `INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, created_at)
     VALUES (?, ?, 'governance.document', ?, ?, 0, 'internal', 'application/pdf', 10, 'x', 'record', 'ready', ?)`,
  ).bind(id, `k-${id}`, documentId, SLOT, AUG_1).run()
  return id
}
async function upload(documentId: string, actor: Actor = manager): Promise<{ status: number, body: any, fileId: string }> {
  const fileId = await file(documentId)
  return { ...await req('POST', `/api/governance/documents/${documentId}/versions`, { fileId, changeNote: 'Updated' }, actor), fileId }
}
const signOff = (documentId: string, number: number, actor: Actor = signer, kind = 'approved') =>
  req('POST', `/api/governance/documents/${documentId}/sign-off`, { kind, number }, actor)
const detail = async (id: string) => (await req('GET', `/api/governance/documents/${id}`)).body

beforeAll(async () => {
  setClock(AUG_1)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = await someone([...COMMITTEE, ...REGISTER], 'Manager')
  signer = await someone(['governance.document.sign-off', 'governance.document.view'], 'Signer')
  const body = await req('POST', '/api/governance/bodies', { name: 'Executive' })
  const post = await req('POST', `/api/governance/bodies/${body.body.id}/posts`, { key: 'secretary', name: 'Secretary', termRule: 'open' })
  ownerPostId = post.body.id
})
beforeEach(() => {
  resetRateLimits()
  setClock(AUG_1)
})
afterAll(() => setClock(undefined))

describe('creating a document (GV-07, D1)', () => {
  it('files a draft owned by a post, with no version yet', async () => {
    const id = await document({ title: 'Safeguarding policy' })
    const { document: doc, versions } = await detail(id)
    expect(doc).toMatchObject({ title: 'Safeguarding policy', ownerPostId, ownerAccountId: null, state: 'draft', latest: null, current: null, visibility: 'staff' })
    expect(versions).toEqual([])
  })

  it('wants exactly one owner', async () => {
    const none = await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: 'Orphan' })
    expect(none.body.code).toBe('governance.document.one-owner')
    const both = await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: 'Twice owned', ownerPostId, ownerAccountId: manager.accountId })
    expect(both.body.code).toBe('governance.document.one-owner')
  })

  it('refuses an unknown kind, a record on a standalone kind and public visibility at creation', async () => {
    expect((await req('POST', '/api/governance/documents', { kind: 'nobody.thing', title: 'X', ownerPostId })).body.code).toBe('governance.document.unknown-kind')
    expect((await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: 'X', ownerPostId, recordType: 'core.production', recordId: 'prd_x' })).body.code).toBe('governance.document.standalone')
    expect((await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: 'X', ownerPostId, visibility: 'public' })).status).not.toBe(200)
  })

  it('refuses someone who does not manage the register', async () => {
    const r = await req('POST', '/api/governance/documents', { kind: 'governance.policy', title: 'X', ownerPostId }, await someone(['governance.document.view']))
    expect(r.status).toBe(403)
  })
})

describe('versions and sign-off (GV-08, GV-09, D2 to D6)', () => {
  it('numbers versions from one and keeps a policy in draft until someone else approves it', async () => {
    const id = await document({ reviewEveryDays: 30 })
    expect((await upload(id)).body.number).toBe(1)
    expect((await detail(id)).document.state).toBe('draft')
    const own = await signOff(id, 1, manager)
    expect(own.status).toBe(403)
    expect(own.body.code).toBe('core.access.own-record')
    const approved = await signOff(id, 1)
    expect(approved.status, JSON.stringify(approved.body)).toBe(200)
    expect(approved.body.nextReviewOn).toBe('2026-08-31')
    const { document: doc, versions } = await detail(id)
    expect(doc).toMatchObject({ state: 'review-due', current: 1, latest: 1, nextReviewOn: '2026-08-31' })
    expect(versions[0].signOffs).toEqual([expect.objectContaining({ kind: 'approved', by: 'Signer' })])
  })

  it('lets an Owner approve a version they uploaded', async () => {
    const boss = owner([...REGISTER], { accountId: await account('Owner') })
    const id = await document()
    expect((await upload(id, boss)).status).toBe(200)
    expect((await signOff(id, 1, boss)).status).toBe(200)
  })

  it('keeps the approved version in force while a newer one waits, and approves only the latest', async () => {
    const id = await document()
    await upload(id)
    await signOff(id, 1)
    await upload(id)
    expect((await detail(id)).document).toMatchObject({ latest: 2, current: 1 })
    expect((await signOff(id, 1)).body.code).toBe('governance.document.not-latest')
    expect((await signOff(id, 2)).status).toBe(200)
    expect((await detail(id)).document.current).toBe(2)
  })

  it('reviews the version in force unchanged, never a draft', async () => {
    const id = await document({ reviewEveryDays: 60 })
    await upload(id)
    expect((await signOff(id, 1, signer, 'reviewed-unchanged')).body.code).toBe('governance.document.no-current')
    await signOff(id, 1)
    setClock(Date.parse('2026-09-20T11:00:00Z'))
    const again = await signOff(id, 1, signer, 'reviewed-unchanged')
    expect(again.body.nextReviewOn).toBe('2026-11-19')
  })

  it('refuses a second upload that read the same latest number', async () => {
    const id = await document()
    const stale = await inContext(() => requireDocument(id))
    await upload(id)
    const fileId = await file(id)
    const outcome = await inContext(async () => {
      const unit = createUnit()
      await uploadVersion(unit.view(), manager, stale, { fileId, changeNote: null })
      return unit.commit().then(() => 'committed', (e: { code?: string }) => e.code)
    })
    expect(outcome).toBe('governance.document.version-taken')
  })

  it('files a kind without sign-off as current straight away, with no review date', async () => {
    const id = await document({ kind: 'governance.other' })
    await upload(id)
    expect((await detail(id)).document).toMatchObject({ state: 'current', current: 1, nextReviewOn: null })
  })
})

describe('state over time (D5, D7)', () => {
  it('goes from current to review due within the warning, then lapsed the day after the review date', async () => {
    const id = await document({ reviewEveryDays: 60 })
    await upload(id)
    await signOff(id, 1)
    expect((await detail(id)).document).toMatchObject({ state: 'current', nextReviewOn: '2026-09-30' })
    setClock(Date.parse('2026-09-05T11:00:00Z'))
    expect((await detail(id)).document.state).toBe('review-due')
    setClock(Date.parse('2026-09-30T22:00:00Z'))
    expect((await detail(id)).document.state).toBe('review-due')
    setClock(Date.parse('2026-09-30T23:30:00Z'))
    expect((await detail(id)).document.state).toBe('lapsed')
  })
})

describe('the owner picker (screens, New document)', () => {
  it('offers the live posts to a document manager, and nobody else', async () => {
    const posts = (await req('GET', '/api/governance/documents/owners')).body.posts
    expect(posts).toContainEqual({ id: ownerPostId, name: 'Secretary', bodyName: 'Executive' })
    expect((await req('GET', '/api/governance/documents/owners', undefined, signer)).status).toBe(403)
  })
})

describe('owners, retiring and publishing (D2, D8, D9)', () => {
  it('lets a holder of the owning post upload and retire, and nobody else', async () => {
    setAccessProvider({ ...testAccess, factAbilities: async () => ({ 'governance.owns-document': ['governance.document.upload'] }) })
    onTestFinished(() => setAccessProvider(testAccess))
    const holder = await account('Holder')
    expect((await req('POST', `/api/governance/posts/${ownerPostId}/terms`, { accountId: holder, capacity: 'elected', startsOn: '2026-08-01' })).status).toBe(200)
    const id = await document()
    const outsider = await someone()
    expect((await upload(id, outsider)).status).toBe(403)
    expect((await req('POST', `/api/governance/documents/${id}/retire`, {}, outsider)).status).toBe(403)
    const asHolder = person([], { accountId: holder })
    expect((await upload(id, asHolder)).status).toBe(200)
    expect((await req('POST', `/api/governance/documents/${id}/retire`, {}, asHolder)).status).toBe(200)
    expect((await detail(id)).document.state).toBe('retired')
    expect((await upload(id)).body.code).toBe('governance.document.retired')
  })

  it('lists only the documents a person may view', async () => {
    const id = await document()
    expect((await req('GET', '/api/governance/documents')).body.documents.map((d: { id: string }) => d.id)).toContain(id)
    expect((await req('GET', '/api/governance/documents', undefined, await someone())).body.documents).toEqual([])
  })

  it('makes a policy public and opens only its version in force to anyone', async () => {
    const id = await document()
    const first = await upload(id)
    await signOff(id, 1)
    const second = await upload(id)
    const anyone = { kind: 'anonymous' } as const
    const read = (fileId: string) => inContext(() => fileAccess.canRead(anyone, { type: 'governance.document', id }, { id: fileId, slot: SLOT }))
    expect(await read(first.fileId)).toBe(false)
    expect((await req('POST', `/api/governance/documents/${id}/publish`, {})).status).toBe(200)
    expect(await read(first.fileId)).toBe(true)
    expect(await read(second.fileId)).toBe(false)
  })

  it('refuses to publish a kind that may not be public, and edits details', async () => {
    const id = await document({ kind: 'governance.other' })
    expect((await req('POST', `/api/governance/documents/${id}/publish`, {})).body.code).toBe('governance.document.not-public')
    expect((await req('PATCH', `/api/governance/documents/${id}`, { title: 'Renamed', ownerAccountId: manager.accountId, ownerPostId: null })).status).toBe(200)
    expect((await detail(id)).document).toMatchObject({ title: 'Renamed', ownerPostId: null, ownerAccountId: manager.accountId })
  })
})

describe('review reminders and lapsing (D7, GV-09)', () => {
  const sweep = () => inContext(async () => reviews(createUnit().view(), { dueAt: Date.now() }))
  const notices = (type: string, accountId: string) => rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ?', type, accountId)
  const events = (name: string, id: string) => rows('SELECT 1 FROM core_events WHERE name = ? AND record_id = ?', name, id)
  async function signed(ownerAccountId: string, title: string): Promise<string> {
    const id = await document({ title, ownerPostId: null, ownerAccountId, reviewEveryDays: 40 })
    await upload(id)
    expect((await signOff(id, 1)).body.nextReviewOn).toBe('2026-09-10')
    return id
  }

  it('sends an owner one digest of everything that came due, once, and announces each lapse once', async () => {
    const ownerId = await account('Olive Owner')
    const first = await signed(ownerId, 'Fire policy')
    const second = await signed(ownerId, 'Lone working policy')
    await sweep()
    expect(await notices('governance.document-review-due', ownerId)).toHaveLength(0)

    setClock(Date.parse('2026-08-12T07:00:00Z'))
    await sweep()
    await sweep()
    const digests = await notices('governance.document-review-due', ownerId)
    expect(digests).toHaveLength(1)
    expect(digests[0]!.payload).toContain('Fire policy')
    expect(digests[0]!.payload).toContain('Lone working policy')
    expect(await events('governance.document.review-due', first)).toHaveLength(1)

    setClock(Date.parse('2026-09-11T07:00:00Z'))
    await sweep()
    await sweep()
    expect(await events('governance.document.lapsed', first)).toHaveLength(1)
    expect(await events('governance.document.lapsed', second)).toHaveLength(1)
    expect(await notices('governance.document-lapsed', ownerId)).toHaveLength(2)
  })

  it('tells again once a sign-off moves the review date, and leaves retired documents alone', async () => {
    const ownerId = await account('Rita Reviewer')
    const id = await signed(ownerId, 'Ticketing policy')
    const gone = await signed(ownerId, 'Old bar policy')
    await req('POST', `/api/governance/documents/${gone}/retire`, {})
    setClock(Date.parse('2026-08-12T07:00:00Z'))
    await sweep()
    expect(await events('governance.document.review-due', id)).toHaveLength(1)
    expect(await events('governance.document.review-due', gone)).toHaveLength(0)
    expect((await signOff(id, 1, signer, 'reviewed-unchanged')).body.nextReviewOn).toBe('2026-09-21')
    setClock(Date.parse('2026-08-23T07:00:00Z'))
    await sweep()
    expect(await events('governance.document.review-due', id)).toHaveLength(2)
  })

  it('reminds whoever holds the owning post on the day', async () => {
    const holder = await account('Pat Postholder')
    const body = await req('POST', '/api/governance/bodies', { name: `Board ${++n}` })
    const post = await req('POST', `/api/governance/bodies/${body.body.id}/posts`, { key: `welfare-${n}`, name: 'Welfare officer', termRule: 'open' })
    await req('POST', `/api/governance/posts/${post.body.id}/terms`, { accountId: holder, capacity: 'elected', startsOn: '2026-08-01' })
    const id = await document({ title: 'Welfare policy', ownerPostId: post.body.id, reviewEveryDays: 40 })
    await upload(id)
    await signOff(id, 1)
    setClock(Date.parse('2026-08-12T07:00:00Z'))
    await sweep()
    expect(await notices('governance.document-review-due', holder)).toHaveLength(1)
  })

  it('announces filing and sign-off', async () => {
    const id = await document()
    await upload(id)
    await signOff(id, 1)
    expect(await events('governance.document.filed', id)).toHaveLength(1)
    expect(await events('governance.document.signed-off', id)).toHaveLength(1)
  })
})
