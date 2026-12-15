// Governance's handover (GV-12 to GV-14; test plan "Handover"): a pack opens once per post and year
// with the checklist, the outgoing holder writes and marks it ready with the sections frozen, only the
// incoming holder receives it, and the task readies a pack left open when the grace ends.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, fact, newId, setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { deliver, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import bodiesPost from '../../server/api/governance/bodies/index.post'
import postsPost from '../../server/api/governance/bodies/[id]/posts.post'
import termsPost from '../../server/api/governance/posts/[id]/terms.post'
import endPost from '../../server/api/governance/terms/[id]/end.post'
import checklistGet from '../../server/api/governance/posts/[id]/checklist.get'
import checklistPut from '../../server/api/governance/posts/[id]/checklist.put'
import openPost from '../../server/api/governance/posts/[id]/handover.post'
import packsGet from '../../server/api/governance/handover/index.get'
import packGet from '../../server/api/governance/handover/[id].get'
import notesPost from '../../server/api/governance/handover/[id]/notes.post'
import notePatch from '../../server/api/governance/handover/[id]/notes/[noteId].patch'
import itemsPost from '../../server/api/governance/handover/[id]/items.post'
import tickPost from '../../server/api/governance/handover/[id]/items/[itemId]/tick.post'
import readyPost from '../../server/api/governance/handover/[id]/ready.post'
import receivePost from '../../server/api/governance/handover/[id]/receive.post'
import attachPost from '../../server/api/governance/handover/[id]/attachments.post'
import attachmentDelete from '../../server/api/governance/handover/[id]/attachments/[fileId].delete'
import packFiles from '../../server/contributions/core.file-access/handover-pack'
import incomingTerm from '../../server/listeners/incoming-term'
import openHandovers from '../../server/tasks/open-handovers'
import mineGet from '../../server/api/governance/mine.get'
import incomingCount from '../../server/contributions/core.count/incoming-handover'
import { decideAccess } from '../../../core/server/interface/access'

const handle = server({
  'POST /api/governance/bodies': bodiesPost,
  'POST /api/governance/bodies/:id/posts': postsPost,
  'POST /api/governance/posts/:id/terms': termsPost,
  'POST /api/governance/terms/:id/end': endPost,
  'GET /api/governance/posts/:id/checklist': checklistGet,
  'PUT /api/governance/posts/:id/checklist': checklistPut,
  'POST /api/governance/posts/:id/handover': openPost,
  'GET /api/governance/handover': packsGet,
  'GET /api/governance/handover/:id': packGet,
  'POST /api/governance/handover/:id/notes': notesPost,
  'PATCH /api/governance/handover/:id/notes/:noteId': notePatch,
  'POST /api/governance/handover/:id/items': itemsPost,
  'POST /api/governance/handover/:id/items/:itemId/tick': tickPost,
  'POST /api/governance/handover/:id/ready': readyPost,
  'POST /api/governance/handover/:id/receive': receivePost,
  'POST /api/governance/handover/:id/attachments': attachPost,
  'DELETE /api/governance/handover/:id/attachments/:fileId': attachmentDelete,
  'GET /api/governance/mine': mineGet,
})
const MANAGE = ['governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage', 'governance.handover.manage']
const START = Date.parse('2026-08-01T11:00:00Z')
const JUNE_25 = Date.parse('2027-06-25T11:00:00Z')

type Actor = ReturnType<typeof person>
async function someone(abilities: string[] = [], name = 'Someone'): Promise<Actor> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'staff\', ?)').bind(id, name, START).run()
  return person(abilities, { accountId: id })
}
let manager: Actor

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
const runTask = () => inContext(async () => openHandovers(createUnit().view(), { dueAt: Date.now() }))
const packsOf = (postId: string) => rows<{ id: string, state: string, yearFrom: string, outgoing: string | null, incoming: string | null }>(
  'SELECT id, state, year_from AS yearFrom, outgoing_account_id AS outgoing, incoming_term_id AS incoming FROM governance_handover_packs WHERE post_id = ?', postId)
const notices = (type: string, accountId: string) => rows('SELECT 1 FROM core_notifications WHERE type_key = ? AND account_id = ?', type, accountId)
const holdsFact = (accountId: string, postId: string) => inContext(() => fact('governance.handing-over', person([], { accountId }), ['governance.post', postId]))

let n = 0
let bodyId = ''
async function post(): Promise<string> {
  const r = await req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `hand-${++n}`, name: `Treasurer ${n}`, termRule: 'year_end' })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.id
}
async function term(postId: string, holder: Actor, startsOn = '2026-08-01'): Promise<string> {
  setClock(START)
  const r = await req('POST', `/api/governance/posts/${postId}/terms`, { accountId: holder.accountId, capacity: 'elected', startsOn })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  setClock(JUNE_25)
  return r.body.id
}
async function openedFor(holder: Actor): Promise<{ postId: string, packId: string }> {
  const postId = await post()
  await term(postId, holder)
  await runTask()
  const [pack] = await packsOf(postId)
  return { postId, packId: pack!.id }
}

beforeAll(async () => {
  setClock(START)
  await setModule('governance', true)
  await setting('core.locale.time-zone', 'Europe/London')
  await setting('core.organisation.year-end', '07-31')
  manager = await someone(MANAGE, 'Manager')
  bodyId = (await req('POST', '/api/governance/bodies', { name: 'Handover committee' })).body.id
})
beforeEach(() => {
  resetRateLimits()
  setClock(JUNE_25)
})
afterAll(() => setClock(undefined))

describe('opening (GV-12, H1)', () => {
  it('opens one pack per post and year, six weeks out, with the checklist and the outgoing holder told', async () => {
    const outgoing = await someone([], 'Olu Outgoing')
    const postId = await post()
    await term(postId, outgoing)
    expect((await req('PUT', `/api/governance/posts/${postId}/checklist`, { items: [{ text: 'Change the bank mandate' }, { text: 'Hand over the keys' }] })).status).toBe(200)

    setClock(Date.parse('2027-06-01T11:00:00Z'))
    await runTask()
    expect(await packsOf(postId)).toHaveLength(0)

    setClock(JUNE_25)
    await runTask()
    await runTask()
    const packs = await packsOf(postId)
    expect(packs).toEqual([expect.objectContaining({ state: 'open', yearFrom: '2027-08-01', outgoing: outgoing.accountId })])
    expect(await notices('governance.handover-opened', outgoing.accountId!)).toHaveLength(1)
    const pack = (await req('GET', `/api/governance/handover/${packs[0]!.id}`, undefined, outgoing)).body
    expect(pack.items.map((i: { text: string }) => i.text)).toEqual(['Change the bank mandate', 'Hand over the keys'])
    expect(pack.access).toMatchObject({ read: true, write: true, ready: true, receive: false })
    expect((await req('GET', '/api/governance/handover', undefined, outgoing)).body.packs.map((p: { id: string }) => p.id)).toEqual([packs[0]!.id])
  })

  it('archives checklist lines left out, without touching packs already open', async () => {
    const outgoing = await someone([], 'Cleo Checklist')
    const postId = await post()
    await req('PUT', `/api/governance/posts/${postId}/checklist`, { items: [{ text: 'One' }, { text: 'Two' }] })
    await term(postId, outgoing)
    await runTask()
    const [first] = (await req('GET', `/api/governance/posts/${postId}/checklist`)).body.items
    await req('PUT', `/api/governance/posts/${postId}/checklist`, { items: [{ id: first.id, text: 'One, reworded' }] })
    expect((await req('GET', `/api/governance/posts/${postId}/checklist`)).body.items.map((i: { text: string }) => i.text)).toEqual(['One, reworded'])
    const [pack] = await packsOf(postId)
    expect((await req('GET', `/api/governance/handover/${pack!.id}`)).body.items).toHaveLength(2)
  })

  it('opens a post\'s next pack early on asking, once, and refuses when no term has an end', async () => {
    const outgoing = await someone([], 'Ezra Early')
    const postId = await post()
    await term(postId, outgoing)
    setClock(Date.parse('2027-01-10T11:00:00Z'))
    const opened = await req('POST', `/api/governance/posts/${postId}/handover`, {})
    expect(opened.status, JSON.stringify(opened.body)).toBe(200)
    expect((await req('POST', `/api/governance/posts/${postId}/handover`, {})).body.id).toBe(opened.body.id)
    expect(await packsOf(postId)).toEqual([expect.objectContaining({ id: opened.body.id, yearFrom: '2027-08-01', outgoing: outgoing.accountId })])
    expect((await req('POST', `/api/governance/posts/${postId}/handover`, {}, outgoing)).status).toBe(403)

    const openEnded = (await req('POST', `/api/governance/bodies/${bodyId}/posts`, { key: `open-${++n}`, name: `Patron ${n}`, termRule: 'open' })).body.id
    await term(openEnded, await someone([], 'Pat Patron'))
    expect((await req('POST', `/api/governance/posts/${openEnded}/handover`, {})).body.code).toBe('governance.handover.nothing-to-open')
  })

  it('opens a pack with no outgoing holder for a vacant post before the year end', async () => {
    const postId = await post()
    await runTask()
    expect(await packsOf(postId)).toEqual([expect.objectContaining({ state: 'open', yearFrom: '2027-08-01', outgoing: null })])
  })
})

describe('writing and ready (GV-13, H2, H3)', () => {
  it('lets the outgoing holder write and refuses anyone else', async () => {
    const outgoing = await someone([], 'Wren Writer')
    const stranger = await someone([], 'Sam Stranger')
    const { packId } = await openedFor(outgoing)
    expect((await req('POST', `/api/governance/handover/${packId}/notes`, { heading: 'Suppliers', body: 'Use the **usual** printer.' }, outgoing)).status).toBe(200)
    const item = await req('POST', `/api/governance/handover/${packId}/items`, { text: 'Renew the licence' }, outgoing)
    expect((await req('POST', `/api/governance/handover/${packId}/items/${item.body.id}/tick`, { done: true }, outgoing)).status).toBe(200)
    expect((await req('POST', `/api/governance/handover/${packId}/notes`, { heading: 'Mine', body: 'Not yours' }, stranger)).body.code).toBe('core.access.denied')
    expect((await req('GET', `/api/governance/handover/${packId}`, undefined, stranger)).status).toBe(403)
    const pack = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body
    expect(pack.notes).toEqual([expect.objectContaining({ heading: 'Suppliers', author: 'Wren Writer' })])
    expect(pack.items.find((i: { text: string }) => i.text === 'Renew the licence').doneBy).toBe('Wren Writer')
  })

  it('freezes the sections when ready, so later changes do not move them (sections-frozen-when-ready)', async () => {
    const outgoing = await someone([], 'Fran Frozen')
    const { postId, packId } = await openedFor(outgoing)
    const termId = (await rows<{ id: string }>('SELECT id FROM governance_terms WHERE post_id = ?', postId))[0]!.id
    const live = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body.sections
    expect(live).toEqual([expect.objectContaining({ section: 'governance.terms', takenAt: null, blocks: [{ kind: 'figures', rows: [{ label: '1 August 2026 to 31 July 2027', value: 'Elected' }] }] })])

    expect((await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)).status).toBe(200)
    expect((await req('POST', `/api/governance/terms/${termId}/end`, { endedOn: '2027-06-30', reason: 'resigned' }, { ...manager, reassertedAt: JUNE_25 })).status).toBe(200)
    const frozen = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body
    expect(frozen.state).toBe('ready')
    expect(frozen.sections).toEqual([expect.objectContaining({ section: 'governance.terms', takenAt: JUNE_25, blocks: live[0].blocks })])
    expect((await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)).body.code).toBe('governance.handover.not-open')
  })

  it('lists the post\'s documents once: live while the pack is written, frozen once it is ready', async () => {
    const outgoing = await someone([], 'Dana Documents')
    const { postId, packId } = await openedFor(outgoing)
    await rows('INSERT INTO governance_documents (id, kind, title, owner_post_id, visibility, created_at, updated_at) VALUES (?, \'governance.policy\', \'Bar licence\', ?, \'staff\', ?, ?)', newId('gvd'), postId, JUNE_25, JUNE_25)
    const open = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body
    expect(open.documents).toEqual([expect.objectContaining({ title: 'Bar licence' })])
    expect(open.sections.map((s: { section: string }) => s.section)).not.toContain('governance.documents')

    expect((await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)).status).toBe(200)
    const ready = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body
    expect(ready.documents).toEqual([])
    expect(ready.sections).toEqual(expect.arrayContaining([expect.objectContaining({ section: 'governance.documents', blocks: [expect.objectContaining({ kind: 'links' })] })]))
  })
})

describe('attachments (part 5, the slot governance.handover-pack / attachments)', () => {
  async function uploaded(packId: string, name: string, slot = 'governance.handover-attachment', state = 'ready'): Promise<string> {
    const id = newId('fil', { random: true })
    await rows(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, original_name, text_class, media_type, byte_size, sha256, access, state, created_at)
      VALUES (?, ?, 'governance.handover-pack', ?, ?, ?, 'internal', 'application/pdf', 2048, 'x', 'record', ?, ?)`, id, `files/${id}`, packId, slot, name, state, JUNE_25)
    return id
  }

  it('puts a checked file in the pack for its holders, takes it out again, and stops both once received', async () => {
    const outgoing = await someone([], 'Fay Files')
    const incoming = await someone([], 'Ian Incoming')
    const stranger = await someone([], 'Sid Stranger')
    const { postId, packId } = await openedFor(outgoing)
    const contract = await uploaded(packId, 'Printer contract.pdf')
    const keys = await uploaded(packId, 'Keys.pdf')

    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: contract }, stranger)).body.code).toBe('core.access.denied')
    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: await uploaded(packId, 'Slow.pdf', undefined, 'pending') }, outgoing)).body.code).toBe('core.files.not-ready')
    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: await uploaded(packId, 'Elsewhere.pdf', 'governance.document-version') }, outgoing)).body.code).toBe('core.files.not-found')
    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: contract }, outgoing)).status).toBe(200)
    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: keys }, outgoing)).status).toBe(200)
    expect((await req('DELETE', `/api/governance/handover/${packId}/attachments/${keys}`, undefined, outgoing)).status).toBe(200)
    const pack = (await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).body
    expect(pack.attachments).toEqual([{ id: contract, name: 'Printer contract.pdf', url: `/files/${contract}`, mediaType: 'application/pdf', byteSize: 2048 }])

    await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)
    await term(postId, incoming, '2027-08-01')
    const canRead = (actor: Actor) => inContext(() => packFiles.canRead(actor as never, { type: 'governance.handover-pack', id: packId }, { id: contract, slot: 'governance.handover-attachment' }))
    expect(await canRead(incoming)).toBe(true)
    expect(await canRead(stranger)).toBe(false)
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, incoming)).status).toBe(200)
    expect((await req('POST', `/api/governance/handover/${packId}/attachments`, { fileId: keys }, outgoing)).body.code).toBe('governance.handover.received')
    expect((await req('DELETE', `/api/governance/handover/${packId}/attachments/${contract}`, undefined, outgoing)).body.code).toBe('governance.handover.received')
  })
})

describe('receiving (GV-14, H4, H5)', () => {
  it('is for the incoming holder only, who is told when their term is recorded after ready (only-incoming-holder-receives)', async () => {
    const outgoing = await someone([], 'Otto Out')
    const incoming = await someone([], 'Ines In')
    const { postId, packId } = await openedFor(outgoing)
    const item = (await req('POST', `/api/governance/handover/${packId}/items`, { text: 'Pass on the float' }, outgoing)).body.id
    await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)
    const incomingTermId = await term(postId, incoming, '2027-08-01')
    await deliver()
    await inContext(async () => {
      const unit = createUnit()
      await incomingTerm({ id: newId('evt'), name: 'governance.term.started', recordType: null, recordId: null, payload: { termId: incomingTermId, postId, startsOn: '2027-08-01' }, announcedAt: JUNE_25 }, unit.view())
      await unit.commit()
    })
    expect((await packsOf(postId))[0]!.incoming).toBe(incomingTermId)
    expect(await notices('governance.handover-ready', incoming.accountId!)).toHaveLength(1)

    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, outgoing)).body.code).toBe('governance.handover.not-incoming')
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {})).body.code).toBe('governance.handover.not-incoming')
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, incoming)).status).toBe(200)
    expect(await notices('governance.handover-received', outgoing.accountId!)).toHaveLength(1)

    const pack = (await req('GET', `/api/governance/handover/${packId}`, undefined, incoming)).body
    expect(pack).toMatchObject({ state: 'received', incoming: 'Ines In', outgoing: 'Otto Out' })
    expect((await req('POST', `/api/governance/handover/${packId}/notes`, { heading: 'Late', body: 'Too late' }, outgoing)).body.code).toBe('governance.handover.received')
    expect((await req('POST', `/api/governance/handover/${packId}/items/${item}/tick`, { done: true }, incoming)).status).toBe(200)
  })

  it('tells and lets in only the holder of the next live term (G2, G3)', async () => {
    const outgoing = await someone([], 'Olga Out')
    const mistaken = await someone([], 'Mo Mistake')
    const next = await someone([], 'Nia Next')
    const later = await someone([], 'Lou Later')
    const { postId, packId } = await openedFor(outgoing)
    const wrong = await term(postId, mistaken, '2027-08-01')
    await deliver()
    const ended = await req('POST', `/api/governance/terms/${wrong}/end`, { endedOn: '2027-08-01', reason: 'recorded-in-error' }, { ...manager, reassertedAt: JUNE_25 } as Actor)
    expect(ended.status, JSON.stringify(ended.body)).toBe(200)
    await term(postId, later, '2028-08-01')
    await deliver()
    await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)
    expect(await notices('governance.handover-ready', mistaken.accountId!)).toHaveLength(0)
    expect(await notices('governance.handover-ready', later.accountId!)).toHaveLength(0)
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, mistaken)).body.code).toBe('core.access.denied')
    const nextTerm = await term(postId, next, '2027-08-01')
    await deliver()
    expect(await notices('governance.handover-ready', next.accountId!)).toHaveLength(1)
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, later)).body.code).toBe('core.access.denied')
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, next)).status).toBe(200)
    expect((await packsOf(postId))[0]!.incoming).toBe(nextTerm)
  })

  it('reaches an incoming holder with nothing else in the console through Your posts, from the moment the pack opens', async () => {
    const outgoing = await someone([], 'Rita Ready')
    const incoming = await someone([], 'Nell New')
    const { postId, packId } = await openedFor(outgoing)
    const [post] = await rows<{ name: string }>('SELECT name FROM governance_posts WHERE id = ?', postId)
    expect((await req('GET', '/api/governance/mine', undefined, incoming)).body.handovers).toEqual([])
    await term(postId, incoming, '2027-08-01')
    expect((await req('GET', '/api/governance/mine', undefined, incoming)).body.handovers).toEqual([{ id: packId, postName: post!.name, state: 'open' }])
    await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)
    expect((await req('GET', '/api/governance/mine', undefined, incoming)).body.handovers).toEqual([{ id: packId, postName: post!.name, state: 'ready' }])
    expect((await req('GET', '/api/governance/mine', undefined, outgoing)).body.handovers).toEqual([])
    expect(await inContext(() => decideAccess(incoming, `/account/posts/handover/${packId}`))).toEqual({ decision: 'allow' })
    expect(await inContext(() => decideAccess(incoming, `/console/governance/handover/${packId}`))).toEqual({ decision: 'not-found' })
  })

  it('puts a ready pack on the incoming holder\'s members\' home until they receive it', async () => {
    const outgoing = await someone([], 'Hal Home')
    const incoming = await someone([], 'Ivy Home')
    const { postId, packId } = await openedFor(outgoing)
    await term(postId, incoming, '2027-08-01')
    const count = (actor: Actor) => inContext(() => incomingCount.value(actor))
    expect(await count(incoming)).toBe(0)
    await req('POST', `/api/governance/handover/${packId}/ready`, {}, outgoing)
    expect(await count(incoming)).toBe(1)
    expect(await count(outgoing)).toBe(0)
    expect((await req('POST', `/api/governance/handover/${packId}/receive`, {}, incoming)).status).toBe(200)
    expect(await count(incoming)).toBe(0)
  })

  it('makes a pack still open ready when the grace ends, and the outgoing holder loses it (task-readies-at-grace-end)', async () => {
    const outgoing = await someone([], 'Gus Grace')
    const { postId, packId } = await openedFor(outgoing)
    expect(await holdsFact(outgoing.accountId!, postId)).toBe(true)

    setClock(Date.parse('2027-08-29T11:00:00Z'))
    await runTask()
    expect((await packsOf(postId))[0]!.state).toBe('open')
    expect(await holdsFact(outgoing.accountId!, postId)).toBe(true)

    setClock(Date.parse('2027-09-01T11:00:00Z'))
    await runTask()
    expect((await packsOf(postId))[0]!.state).toBe('ready')
    expect(await holdsFact(outgoing.accountId!, postId)).toBe(false)
    expect((await req('GET', `/api/governance/handover/${packId}`, undefined, outgoing)).status).toBe(403)
  })
})
