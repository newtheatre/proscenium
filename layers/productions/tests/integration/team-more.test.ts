// The team's extras (PD-07 to PD-10): credited people offered, the contact sheet, a removed credit
// restored hidden, and the person told when they are added.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import createProduction from '../../../core/server/api/core/productions/index.post'
import { listTerms } from '../../../core/server/vocabularies/service'
import { env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import seed from '../../server/listeners/positions'
import teamGet from '../../server/api/productions/[id]/team/index.get'
import teamPost from '../../server/api/productions/[id]/team/index.post'
import contactsGet from '../../server/api/productions/[id]/team/contacts.get'
import sharingPut from '../../server/api/productions/[id]/team/sharing.put'
import { restoreCredits } from '../../server/team-follow'

const handle = server({
  'POST /api/core/productions': createProduction,
  'GET /api/productions/:id/team': teamGet,
  'POST /api/productions/:id/team': teamPost,
  'GET /api/productions/:id/team/contacts': contactsGet,
  'PUT /api/productions/:id/team/sharing': sharingPut,
})
const manager = person(['core.production.create', 'core.production.edit', 'productions.team.manage'])

async function req<T = any>(method: string, path: string, body?: object, actor = manager): Promise<{ status: number, body: T }> {
  const r = await handle(new Request(`https://test${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('idem') },
    body: body === undefined ? undefined : JSON.stringify(body),
  }))
  return { status: r.status, body: await r.json() as T }
}

async function account(name: string, phone: string | null = null): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, phone, origin, created_at) VALUES (?, ?, ?, \'staff\', ?)').bind(id, name, phone, Date.now()).run()
  return id
}

let n = 0
async function production(): Promise<string> {
  const { status, body } = await req('POST', '/api/core/productions', { title: `Team more ${++n}`, kind: 'own' })
  expect(status).toBe(200)
  return body.id
}
const position = async (name: string) => (await rows<{ id: string }>('SELECT id FROM productions_positions WHERE name = ? AND archived_at IS NULL', name))[0]!.id
const add = (productionId: string, body: object) => req('POST', `/api/productions/${productionId}/team`, body)
const member = (accountId: string) => person(['productions.team.view'], { accountId })
const setSheet = (on: boolean) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), 'productions.team.contact-sheet', on, { reason: 'test', confirm: true })
  await unit.commit()
})

beforeAll(async () => {
  await setModule('productions', true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await changeSetting(unit.view(), 'core.site.origin', 'https://test', { reason: 'test', confirm: true })
    await seed({ payload: { moduleId: 'productions' } } as never, unit.view())
    await unit.commit()
  })
})
beforeEach(() => resetRateLimits())

describe('credited people not on the team (PD-07)', () => {
  it('lists a credited account with a matched position, and adding on that credit writes no second one', async () => {
    const p = await production()
    const ava = await account('Ava Credited')
    const section = (await inContext(() => listTerms('core.credit-section')))[0]!.id
    const creditId = newId('crd')
    await env.DB.prepare('INSERT INTO core_production_credits (id, production_id, account_id, credited_name, role, section_term_id, visibility, sort) VALUES (?, ?, ?, ?, ?, ?, \'public\', 0)')
      .bind(creditId, p, ava, 'Ava Credited', 'Director', section).run()
    const page = await req('GET', `/api/productions/${p}/team`)
    expect(page.body.credited).toEqual([{ creditId, accountId: ava, name: 'Ava Credited', role: 'Director', positionId: await position('Director') }])
    expect((await add(p, { accountId: ava, positionId: await position('Director'), creditId })).body.creditId).toBe(creditId)
    expect(await rows('SELECT id FROM core_production_credits WHERE production_id = ? AND account_id = ?', p, ava)).toHaveLength(1)
    expect((await req('GET', `/api/productions/${p}/team`)).body.credited).toEqual([])
    expect((await add(p, { accountId: ava, positionId: await position('Producer'), creditId })).status).toBe(409)
  })
})

describe('the contact sheet (PD-08)', () => {
  it('shows only those who share, read from their account now; my switch is mine; the setting off hides all', async () => {
    const p = await production()
    const [bea, cal, out] = [await account('Bea Sharer', '07700 900001'), await account('Cal Private', '07700 900002'), await account('Dee Outside')]
    await add(p, { accountId: bea, positionId: await position('Director') })
    await add(p, { accountId: cal, positionId: await position('Producer') })
    expect((await req('GET', `/api/productions/${p}/team/contacts`, undefined, member(bea))).body).toMatchObject({ enabled: true, onTeam: true, sharing: false, contacts: [] })
    expect((await req('PUT', `/api/productions/${p}/team/sharing`, { share: true }, member(bea))).status).toBe(200)
    await env.DB.prepare('UPDATE core_accounts SET phone = ? WHERE id = ?').bind('07700 900009', bea).run()
    const sheet = await req('GET', `/api/productions/${p}/team/contacts`, undefined, member(cal))
    expect(sheet.body).toMatchObject({ sharing: false, contacts: [{ accountId: bea, name: 'Bea Sharer', positions: ['Director'], phone: '07700 900009' }] })
    expect((await req('PUT', `/api/productions/${p}/team/sharing`, { share: true }, member(out))).status).toBe(403)
    expect(await rows('SELECT share_contact FROM productions_team_members WHERE production_id = ? AND account_id = ?', p, cal)).toEqual([{ share_contact: 0 }])
    await setSheet(false)
    expect((await req('GET', `/api/productions/${p}/team/contacts`, undefined, member(cal))).body).toMatchObject({ enabled: false, contacts: [] })
    await setSheet(true)
  })
})

describe('the credit follows the team (PD-09) and the person is told (PD-10)', () => {
  it('restores a hidden credit removed in core for a current member, and tells the added person once', async () => {
    const p = await production()
    const eve = await account('Eve Member')
    const { body } = await add(p, { accountId: eve, positionId: await position('Stage manager') })
    expect(await rows('SELECT id FROM core_notifications WHERE type_key = \'productions.team.added\' AND account_id = ?', eve)).toHaveLength(1)
    await env.DB.prepare('DELETE FROM core_production_credits WHERE id = ?').bind(body.creditId).run()
    const restored = await inContext(async () => {
      const unit = createUnit()
      const count = await restoreCredits(unit.view())
      await unit.commit()
      return count
    })
    expect(restored).toBeGreaterThanOrEqual(1)
    const [row] = await rows<{ credit_id: string }>('SELECT credit_id FROM productions_team_members WHERE id = ?', body.teamMemberId)
    expect(row!.credit_id).not.toBe(body.creditId)
    expect(await rows('SELECT visibility, role, account_id FROM core_production_credits WHERE id = ?', row!.credit_id)).toEqual([{ visibility: 'hidden', role: 'Stage manager', account_id: eve }])
  })
})
