// Call kinds and their rooms (RH-06, C1, B7): each kind books its room for a Spaces purpose the
// theatre may change, and a call made afterwards books for the new one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import listKinds from '../../server/api/rehearsals/kinds/index.get'
import setKind from '../../server/api/rehearsals/kinds/[id].put'
import callKindsStep from '../../server/contributions/core.setup-step/call-kinds'
import { at, code, kind, manager, ok, production, ready, req, room } from './stage'

const app = server({ 'GET /api/rehearsals/kinds': listKinds, 'PUT /api/rehearsals/kinds/:id': setKind })
const admin = person(['rehearsals.settings.manage'])
async function k<T = any>(method: string, path: string, body?: unknown, actor = admin): Promise<{ status: number, body: T }> {
  const response = await call(app, method, `/api/rehearsals/kinds${path}`, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

beforeAll(ready)
afterAll(() => setClock(undefined))

describe('call kinds and their rooms (RH-06)', () => {
  it('lists the starting kinds with their starting purposes and the purposes to choose from', async () => {
    await kind()
    const got = ok(await k('GET', ''))
    const bySlug = Object.fromEntries(got.kinds.map((x: any) => [x.slug, x.purposeSlug]))
    expect(bySlug).toMatchObject({ rehearsal: 'rehearsal', technical: 'technical', dress: 'technical', fitting: 'rehearsal' })
    expect(got.purposes.map((p: any) => p.slug)).toEqual(expect.arrayContaining(['rehearsal', 'technical']))
    expect((await k('GET', '', undefined, person([]))).status).toBe(403)
  })

  it('points a kind at another purpose, and a call made afterwards books for it', async () => {
    const fight = await kind('fight')
    ok(await k('PUT', `/${fight}`, { purposeSlug: 'technical' }))
    expect(ok(await k('GET', '')).kinds.find((x: any) => x.id === fight).purposeSlug).toBe('technical')
    const { productionId } = await production()
    const { bookableId } = await room()
    const made = ok(await req(manager(), 'POST', '/api/rehearsals/calls', { productionId, kindTermId: fight, title: null, startsAt: at(2, 19), endsAt: at(2, 21), bookableId, place: null, notes: null, privateNotes: null }))
    expect(await rows('SELECT p.slug FROM spaces_bookings b JOIN spaces_purposes p ON p.id = b.purpose_id WHERE b.origin_type = \'rehearsals.call\' AND b.origin_id = ?', made.callId)).toEqual([{ slug: 'technical' }])
    expect(await rows('SELECT 1 FROM core_audit WHERE detail LIKE \'%"kind":"fight"%\'')).toHaveLength(1)
  })

  it('refuses a purpose Spaces does not have, and a kind that is not a call kind', async () => {
    const music = await kind('music')
    expect(code(await k('PUT', `/${music}`, { purposeSlug: 'jousting' }))).toBe('rehearsals.room')
    expect((await k('PUT', `/${newId('trm')}`, { purposeSlug: 'technical' })).status).toBe(404)
  })
})

describe('the setup step (Rehearsals part 5)', () => {
  it('is done while every call kind in use books for a purpose Spaces has in use', async () => {
    const odd = await kind('fitting')
    expect(await inContext(() => callKindsStep.done())).toBe(true)
    await rows('INSERT INTO rehearsals_kind_purposes (term_id, purpose_slug, updated_at) VALUES (?, \'no-such-purpose\', 0)', odd)
    expect(await inContext(() => callKindsStep.done())).toBe(false)
    await rows('DELETE FROM rehearsals_kind_purposes WHERE term_id = ?', odd)
  })
})
