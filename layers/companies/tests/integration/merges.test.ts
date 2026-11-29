// CO-10 (part 8, merge-moves-and-undoes): a merge moves the duplicate's engagements and contacts to the
// company kept, a person who acts for both keeps one row, and an undo within the period restores both;
// the event fires once each way.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import type { Actor } from '#kit'
import { call, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { house, NOV_16, ready } from '../../../box-office/tests/integration/stage'
import companiesPost from '../../server/api/companies/index.post'
import companyGet from '../../server/api/companies/[id]/index.get'
import contactsPost from '../../server/api/companies/[id]/contacts.post'
import engagementsPost from '../../server/api/companies/[id]/engagements.post'
import mergeGet from '../../server/api/companies/[id]/merge.get'
import mergePost from '../../server/api/companies/[id]/merge.post'
import undoPost from '../../server/api/companies/[id]/merges/[merge]/undo.post'

const app = server({
  'POST /api/companies': companiesPost,
  'GET /api/companies/:id': companyGet,
  'POST /api/companies/:id/contacts': contactsPost,
  'POST /api/companies/:id/engagements': engagementsPost,
  'GET /api/companies/:id/merge': mergeGet,
  'POST /api/companies/:id/merge': mergePost,
  'POST /api/companies/:id/merges/:merge/undo': undoPost,
})

const DAY = 86_400_000
const LATER = NOV_16 + 31 * DAY
const admin = person(['companies.company.merge', 'companies.contact.manage', 'companies.engagement.manage'], { reassertedAt: LATER })
const manager = person(['companies.company.manage'])

async function req<T = any>(actor: Actor, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function account(): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Contact\', \'self\', 0, 0)', id)
  return id
}

/** Two companies: the duplicate has an engagement for a production and two contacts, one of whom also acts for the survivor. */
async function pair(name: string) {
  const [shared, own, kept] = [await account(), await account(), await account()]
  const survivorId = (await req(admin, 'POST', '/api/companies', { name })).body.companyId as string
  const mergedId = (await req(admin, 'POST', '/api/companies', { name: `${name} Ltd` })).body.companyId as string
  await req(admin, 'POST', `/api/companies/${survivorId}/contacts`, { accountId: kept, receives: ['schedule'] })
  await req(admin, 'POST', `/api/companies/${survivorId}/contacts`, { accountId: shared, receives: ['schedule'] })
  await req(admin, 'POST', `/api/companies/${mergedId}/contacts`, { accountId: shared, receives: ['schedule'] })
  await req(admin, 'POST', `/api/companies/${mergedId}/contacts`, { accountId: own, receives: ['schedule'] })
  const h = await house(10, { open: false })
  const engagementId = (await req(admin, 'POST', `/api/companies/${mergedId}/engagements`, { kind: 'visiting', productionId: h.productionId })).body.engagementId as string
  return { survivorId, mergedId, engagementId, productionId: h.productionId, own, shared }
}

const live = (companyId: string) => rows<{ account_id: string, is_primary: number }>('SELECT account_id, is_primary FROM companies_contacts WHERE company_id = ? AND ended_at IS NULL ORDER BY is_primary DESC, account_id', companyId)
const events = (companyId: string) => rows<{ payload: string }>('SELECT payload FROM core_events WHERE name = \'companies.company.merged\' AND record_id = ?', companyId)
const companyName = async (productionId: string) => (await rows<{ company_name: string | null }>('SELECT company_name FROM core_productions WHERE id = ?', productionId))[0]!.company_name

beforeAll(async () => {
  setClock(NOV_16)
  await ready()
  await setModule('companies', true)
})
afterAll(() => setClock(NOV_16))

describe('merging companies (CO-10, G5)', () => {
  it('previews, then moves everything to the company kept and archives the duplicate', async () => {
    const p = await pair('Northern Players')
    expect((await req(admin, 'GET', `/api/companies/${p.mergedId}/merge?intoId=${p.survivorId}`)).body).toEqual({ engagements: 1, contacts: 1, ended: 1 })
    const before = await live(p.mergedId)

    const merged = await req(admin, 'POST', `/api/companies/${p.mergedId}/merge`, { intoId: p.survivorId })
    expect(merged.status).toBe(200)
    expect(await rows('SELECT company_id FROM companies_engagements WHERE id = ?', p.engagementId)).toEqual([{ company_id: p.survivorId }])
    const after = await live(p.survivorId)
    expect(after.map(c => c.account_id).sort()).toEqual(expect.arrayContaining([p.own, p.shared]))
    expect(after.filter(c => c.account_id === p.shared)).toHaveLength(1)
    expect(after.filter(c => c.is_primary)).toHaveLength(1)
    expect(await live(p.mergedId)).toEqual([])
    expect(await rows('SELECT merged_into_id, archived_at IS NOT NULL AS archived FROM companies_companies WHERE id = ?', p.mergedId)).toEqual([{ merged_into_id: p.survivorId, archived: 1 }])
    expect(await companyName(p.productionId)).toBe('Northern Players')
    expect((await req(admin, 'GET', `/api/companies/${p.mergedId}`)).status).toBe(404)
    expect((await req(admin, 'POST', `/api/companies/${p.mergedId}/merge`, { intoId: p.survivorId })).body.code).toBe('companies.merge.already')

    const undone = await req(admin, 'POST', `/api/companies/${p.survivorId}/merges/${merged.body.mergeId}/undo`, {})
    expect(undone.status).toBe(200)
    expect(await rows('SELECT company_id FROM companies_engagements WHERE id = ?', p.engagementId)).toEqual([{ company_id: p.mergedId }])
    expect(await live(p.mergedId)).toEqual(before)
    expect((await live(p.survivorId)).map(c => c.account_id)).not.toContain(p.own)
    expect(await rows('SELECT merged_into_id, archived_at FROM companies_companies WHERE id = ?', p.mergedId)).toEqual([{ merged_into_id: null, archived_at: null }])
    expect(await companyName(p.productionId)).toBe('Northern Players Ltd')
    expect((await events(p.survivorId)).map(e => JSON.parse(e.payload).undone)).toEqual([false, true])
    expect((await req(admin, 'POST', `/api/companies/${p.survivorId}/merges/${merged.body.mergeId}/undo`, {})).body.code).toBe('companies.merge.undone')
  })

  it('refuses a merge into itself, into an archived company, without the ability, and an undo after the period', async () => {
    const p = await pair('Southern Players')
    expect((await req(admin, 'POST', `/api/companies/${p.mergedId}/merge`, { intoId: p.mergedId })).body.code).toBe('companies.merge.same')
    expect((await req(manager, 'POST', `/api/companies/${p.mergedId}/merge`, { intoId: p.survivorId })).status).toBe(403)
    const merged = await req(admin, 'POST', `/api/companies/${p.mergedId}/merge`, { intoId: p.survivorId })
    const other = (await req(admin, 'POST', '/api/companies', { name: 'Eastern Players' })).body.companyId as string
    expect((await req(admin, 'POST', `/api/companies/${other}/merge`, { intoId: p.mergedId })).body.code).toBe('companies.merge.archived')
    setClock(LATER)
    expect((await req(admin, 'POST', `/api/companies/${p.survivorId}/merges/${merged.body.mergeId}/undo`, {})).body.code).toBe('companies.merge.too-late')
    expect(await events(p.survivorId)).toHaveLength(1)
  })
})
