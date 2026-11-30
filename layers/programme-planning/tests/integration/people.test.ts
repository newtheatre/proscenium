// N2, W7 and part 2's merges: an entry's contacts and members, set as a whole; contacts still told get
// its slot notices and see it on My entries; an account merge keeps one row; a company merge moves its
// entries and the undo moves them back; the entries list searches titles.
import { describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import type { Actor } from '#kit'
import { call, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import peoplePut from '../../server/api/programme-planning/entries/[entry]/people.put'
import entryGet from '../../server/api/programme-planning/entries/[entry]/index.get'
import noticesGet from '../../server/api/programme-planning/plans/[id]/notices.get'
import listGet from '../../server/api/programme-planning/plans/[id]/entries/list.get'
import mineGet from '../../server/api/programme-planning/mine.get'
import { settlePeople } from '../../server/people'
import { companyMerged } from '../../server/company-merges'
import { NOV_24, production, programmer, req, season, started, venue } from './stage'

const app = server({
  'PUT /api/programme-planning/entries/:entry/people': peoplePut,
  'GET /api/programme-planning/entries/:entry': entryGet,
  'GET /api/programme-planning/plans/:id/notices': noticesGet,
  'GET /api/programme-planning/plans/:id/entries/list': listGet,
  'GET /api/programme-planning/mine': mineGet,
})
async function ask(actor: Actor, method: string, path: string, body?: unknown) {
  const response = await call(app, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const run = (fn: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) => inContext(async () => {
  const unit = createUnit()
  await fn(unit.view())
  await unit.commit()
})
async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', 0)', id, name)
  return id
}
const JAN_19 = Date.UTC(2027, 0, 19, 19)
let halls = 0

/** An accepted entry, scheduled and placed on a published plan, so it is owed its first notice. */
async function scheduled(title: string) {
  const s = await season()
  const planId = await started(s.slug)
  const entryId = (await req(programmer, 'POST', `/api/programme-planning/plans/${planId}/entries`, { title, kind: 'visiting' })).body.entryId as string
  const prod = await production(s.id, { title })
  await rows('UPDATE programme_planning_entries SET state = \'accepted\', production_id = ? WHERE id = ?', prod, entryId)
  const place = await venue(`People Hall ${++halls}`)
  const performanceId = newId('perf')
  await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, \'2027-01-19\', \'scheduled\', 0)').bind(performanceId, prod, place.venueId, place.spaceId, JAN_19, JAN_19 + 5_400_000).run()
  await env.DB.prepare('INSERT INTO programme_planning_placements (performance_id, entry_id, created_at, updated_at) VALUES (?, ?, 0, 0)').bind(performanceId, entryId).run()
  await rows('UPDATE programme_planning_plans SET state = \'published\', published_at = ? WHERE id = ?', NOV_24, planId)
  return { planId, entryId }
}

describe('an entry\'s people', () => {
  it('sets contacts and members as a whole, tells the contacts still told and shows them the entry', async () => {
    const { planId, entryId } = await scheduled('People Show')
    const [told, quiet, member] = [await account('Cara Contact'), await account('Quinn Quiet'), await account('Mel Member')]
    const set = await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: [
      { accountId: told, role: 'contact', told: true },
      { accountId: quiet, role: 'contact', told: false },
      { accountId: member, role: 'member', told: false },
    ] })
    expect(set.status, JSON.stringify(set.body)).toBe(200)
    expect((await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: [{ accountId: told, role: 'contact', told: true }, { accountId: told, role: 'member', told: false }] })).body.code).toBe('programme-planning.people.twice')
    expect((await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: [{ accountId: 'acc_nobody', role: 'contact', told: true }] })).status).toBe(404)

    const detail = await ask(programmer, 'GET', `/api/programme-planning/entries/${entryId}`)
    expect(detail.body.people.map((p: any) => [p.name, p.role, p.told])).toEqual([['Cara Contact', 'contact', true], ['Quinn Quiet', 'contact', false], ['Mel Member', 'member', false]])

    const notices = (await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/notices`)).body.notices
    expect(notices).toEqual([expect.objectContaining({ entryId, recipients: ['Cara Contact'] })])
    const mine = await ask(person([], { accountId: told }), 'GET', '/api/programme-planning/mine')
    expect(mine.body.entries.map((e: any) => e.title)).toEqual(['People Show'])
    expect((await ask(person([], { accountId: member }), 'GET', '/api/programme-planning/mine')).body.entries).toEqual([])

    expect((await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: [] })).status).toBe(200)
    expect((await ask(programmer, 'GET', `/api/programme-planning/entries/${entryId}`)).body.people).toEqual([])
  })

  it('keeps the contact when two merged accounts were both on an entry', async () => {
    const { entryId } = await scheduled('Merged Show')
    const [kept, old] = [await account('Sam Kept'), await account('Sam Old')]
    await ask(programmer, 'PUT', `/api/programme-planning/entries/${entryId}/people`, { people: [{ accountId: kept, role: 'member', told: false }, { accountId: old, role: 'contact', told: true }] })
    const mergeId = newId('mrg')
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', kept, old)
    await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?)', mergeId, kept, old, kept, NOV_24, NOV_24 + 86_400_000)
    await run(unit => settlePeople(unit, { mergeId, survivorId: kept, mergedAccountId: old }))
    await run(unit => settlePeople(unit, { mergeId, survivorId: kept, mergedAccountId: old }))
    expect((await ask(programmer, 'GET', `/api/programme-planning/entries/${entryId}`)).body.people.map((p: any) => [p.name, p.role])).toEqual([['Sam Old', 'contact']])
  })

  it('moves entries with a company merge and back with its undo, and searches titles', async () => {
    const { planId, entryId } = await scheduled('Moving Company Show')
    const [kept, merged] = [newId('cmp'), newId('cmp')]
    await rows('UPDATE programme_planning_entries SET company_id = ? WHERE id = ?', merged, entryId)
    const mergeId = newId('cmm')
    await run(unit => companyMerged(unit, { mergeId, survivorId: kept, mergedId: merged, undone: false }))
    const company = async () => (await rows<{ company_id: string }>('SELECT company_id FROM programme_planning_entries WHERE id = ?', entryId))[0]!.company_id
    expect(await company()).toBe(kept)
    await run(unit => companyMerged(unit, { mergeId, survivorId: kept, mergedId: merged, undone: true }))
    expect(await company()).toBe(merged)

    const found = await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/entries/list?view=all&q=compan`)
    expect(found.status, JSON.stringify(found.body)).toBe(200)
    expect(found.body.rows.map((r: any) => r.id)).toEqual([entryId])
    expect((await ask(programmer, 'GET', `/api/programme-planning/plans/${planId}/entries/list?view=all&q=nothing`)).body.rows).toEqual([])
  })
})
