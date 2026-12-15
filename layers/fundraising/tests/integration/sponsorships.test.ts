// Sponsorships (FR-30, FR-31; part 3, S1, S2): proposed until agreed, then started, ended and lapsed by
// the daily task on their dates; the terms are fixed once agreed; a renewal is a new linked row; the
// person who looks after one is reminded once; benefits are a checklist, overdue once past their day.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import terms from '../../server/tasks/sponsorship-terms'
import sweep from '../../server/tasks/sweep-retention'
import listGet from '../../server/api/fundraising/sponsorships/index.get'
import listPost from '../../server/api/fundraising/sponsorships/index.post'
import optionsGet from '../../server/api/fundraising/sponsorships/options.get'
import oneGet from '../../server/api/fundraising/sponsorships/[id]/index.get'
import onePatch from '../../server/api/fundraising/sponsorships/[id]/index.patch'
import renewPost from '../../server/api/fundraising/sponsorships/[id]/renew.post'
import benefitPost from '../../server/api/fundraising/sponsorships/[id]/benefits/index.post'
import benefitPatch from '../../server/api/fundraising/sponsorships/[id]/benefits/[benefitId].patch'
import benefitDelete from '../../server/api/fundraising/sponsorships/[id]/benefits/[benefitId].delete'

const NOV_29 = Date.UTC(2026, 10, 29, 12) // not-policy: a test's moment
const DAY = 86_400_000 // not-policy: a day in milliseconds
const handle = server({
  'GET /api/fundraising/sponsorships': listGet,
  'POST /api/fundraising/sponsorships': listPost,
  'GET /api/fundraising/sponsorships/options': optionsGet,
  'GET /api/fundraising/sponsorships/:id': oneGet,
  'PATCH /api/fundraising/sponsorships/:id': onePatch,
  'POST /api/fundraising/sponsorships/:id/renew': renewPost,
  'POST /api/fundraising/sponsorships/:id/benefits': benefitPost,
  'PATCH /api/fundraising/sponsorships/:id/benefits/:benefitId': benefitPatch,
  'DELETE /api/fundraising/sponsorships/:id/benefits/:benefitId': benefitDelete,
})
const officer = person(['fundraising.sponsorship.manage'])
const committee = person(['fundraising.sponsorship.view'])

async function req<T = any>(method: string, path: string, body?: unknown, actor = officer): Promise<{ status: number, body: T }> {
  const response = await call(handle, method, path, { actor, body, headers: method === 'GET' ? {} : { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}
const runTerms = () => commit(unit => terms(unit))
const stateOf = async (id: string) => (await rows<{ state: string }>('SELECT state FROM fundraising_sponsorships WHERE id = ?', id))[0]!.state

let keeper = ''
let headline = ''
let tickets = ''
let programme = ''
let season = ''
beforeAll(async () => {
  setClock(NOV_29)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  // Enabling a module seeds its vocabularies (core's seed-vocabularies listener), which setModule skips.
  await inContext(() => ensureVocabularies())
  keeper = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, 'Sam Keeper', 'invite', ?, ?)").bind(keeper, NOV_29, NOV_29).run()
  season = newId('sea')
  await env.DB.prepare("INSERT INTO core_seasons (id, slug, name, starts_on, ends_on, state, created_at) VALUES (?, 'spring-2027', 'Spring 2027', '2027-01-01', '2027-06-30', 'published', ?)").bind(season, NOV_29).run()
  const options = await req('GET', '/api/fundraising/sponsorships/options')
  expect(options.status).toBe(200)
  headline = options.body.levels.find((l: { label: string }) => l.label === 'Headline').id
  tickets = options.body.benefitKinds.find((k: { label: string }) => k.label === 'Tickets').id
  programme = options.body.benefitKinds.find((k: { label: string }) => k.label === 'Programme credit').id
  expect(options.body.seasons.map((s: { id: string }) => s.id)).toContain(season)
})

const fields = (over: Record<string, unknown> = {}) => ({
  sponsorName: 'Acme Printing', contactName: 'Pat Acme', contactEmail: 'Pat@Acme.example', levelTermId: headline,
  covers: 'season', seasonId: season, productionId: null, amountMinor: 150000, inKind: null,
  startsOn: '2026-12-01', endsOn: '2027-06-30', acknowledge: true, link: 'https://acme.example', lookedAfterBy: keeper, note: 'Met at the fair.', ...over,
})

describe('FR-30: recording a sponsorship', () => {
  it('records an approach as proposed, refusing what the terms cannot be', async () => {
    expect((await req('POST', '/api/fundraising/sponsorships', fields({ endsOn: '2026-11-30' }))).body.code).toBe('fundraising.sponsorship.ends-first')
    expect((await req('POST', '/api/fundraising/sponsorships', fields({ seasonId: null }))).body.code).toBe('fundraising.sponsorship.season-needed')
    expect((await req('POST', '/api/fundraising/sponsorships', fields({ link: 'http://acme.example' }))).status).toBe(422)
    expect((await req('POST', '/api/fundraising/sponsorships', fields(), committee)).status).toBe(403)
    const made = await req('POST', '/api/fundraising/sponsorships', fields())
    expect(made.status).toBe(200)
    const read = await req('GET', `/api/fundraising/sponsorships/${made.body.sponsorshipId}`, undefined, committee)
    expect(read.body.sponsorship).toMatchObject({ state: 'proposed', level: 'Headline', coversName: 'Spring 2027', contactEmail: 'pat@acme.example', lookedAfterName: 'Sam Keeper', currency: 'GBP' })
    expect(read.body.canManage).toBe(false)
  })

  it('agrees only with money or support in kind, then fixes the terms but not the contact', async () => {
    const none = (await req('POST', '/api/fundraising/sponsorships', fields({ amountMinor: 0 }))).body.sponsorshipId
    expect((await req('PATCH', `/api/fundraising/sponsorships/${none}`, { step: 'agree' })).body.code).toBe('fundraising.sponsorship.nothing-agreed')
    const id = (await req('POST', '/api/fundraising/sponsorships', fields())).body.sponsorshipId
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })).status).toBe(200)
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.sponsorship.agreed' AND payload LIKE ?", `%${id}%`)).toHaveLength(1)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, fields({ amountMinor: 100000 }))).body.code).toBe('fundraising.sponsorship.terms-fixed')
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, fields({ contactName: 'Jo Acme' }))).status).toBe(200)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })).body.code).toBe('fundraising.sponsorship.wrong-state')
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'withdraw', reason: 'The sponsor\'s budget was cut.' })).status).toBe(200)
    expect(await stateOf(id)).toBe('withdrawn')
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, fields())).body.code).toBe('fundraising.sponsorship.closed')
  })

  it('withdraws only with a reason, keeps it on the record and leaves it out of the audit', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields())).body.sponsorshipId
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'withdraw' })).status).toBe(422)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'withdraw', reason: '   ' })).status).toBe(422)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'withdraw', reason: 'x'.repeat(501) })).status).toBe(422)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree', reason: 'Not asked for' })).status).toBe(422)
    expect(await stateOf(id)).toBe('proposed')
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'withdraw', reason: '  They chose another venue.  ' })).status).toBe(200)
    const read = await req('GET', `/api/fundraising/sponsorships/${id}`, undefined, committee)
    expect(read.body.sponsorship).toMatchObject({ state: 'withdrawn', withdrawReason: 'They chose another venue.' })
    const audit = await rows<{ detail: string }>("SELECT detail FROM core_audit WHERE record_type = 'fundraising.sponsorship' AND record_id = ? AND action = 'state'", id)
    expect(audit).toHaveLength(1)
    expect(JSON.parse(audit[0]!.detail)).toEqual({ from: 'proposed', to: 'withdrawn' })
  })

  it('has no withdrawal reason until it is withdrawn, and none on its renewal', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields())).body.sponsorshipId
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.sponsorship.withdrawReason).toBeNull()
    await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
    const renewal = (await req('POST', `/api/fundraising/sponsorships/${id}/renew`, {})).body.sponsorshipId
    expect((await req('PATCH', `/api/fundraising/sponsorships/${renewal}`, { step: 'withdraw', reason: 'Renewed too early.' })).status).toBe(200)
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.sponsorship.withdrawReason).toBeNull()
  })
})

describe('Part 3 by task, and S2', () => {
  it('starts, ends and lapses on the dates, and reminds the keeper once', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields({ startsOn: '2026-12-01', endsOn: '2027-03-31' }))).body.sponsorshipId
    await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
    await runTerms()
    expect(await stateOf(id)).toBe('agreed')
    setClock(Date.UTC(2026, 11, 1, 12))
    await runTerms()
    expect(await stateOf(id)).toBe('active')
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.sponsorship-renewal-due'")).toHaveLength(0)
    setClock(Date.UTC(2027, 0, 29, 12))
    await runTerms()
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.sponsorship-renewal-due'")).toHaveLength(0)
    // Sixty days before 31 March.
    setClock(Date.UTC(2027, 0, 30, 12))
    await runTerms()
    await runTerms()
    const told = await rows<{ account_id: string }>("SELECT account_id FROM core_notifications WHERE type_key = 'fundraising.sponsorship-renewal-due'")
    expect(told).toEqual([{ account_id: keeper }])
    setClock(Date.UTC(2027, 3, 1, 12))
    await runTerms()
    expect(await stateOf(id)).toBe('ended')
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.sponsorship.ended' AND payload LIKE ?", `%${id}%`)).toHaveLength(1)
    setClock(Date.UTC(2027, 2, 31, 12) + 90 * DAY)
    await runTerms()
    expect(await stateOf(id)).toBe('ended')
    setClock(Date.UTC(2027, 2, 31, 12) + 91 * DAY)
    await runTerms()
    expect(await stateOf(id)).toBe('lapsed')
    expect(await rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.sponsorship' AND record_id = ? AND action = 'state'", id)).toHaveLength(4)
    setClock(NOV_29)
  })

  it('starts a whole season of sponsorships in one run, and reminds them all in the next', async () => {
    const ids: string[] = []
    for (let i = 0; i < 30; i++) {
      const id = (await req('POST', '/api/fundraising/sponsorships', fields({ startsOn: '2027-06-01', endsOn: '2027-07-31' }))).body.sponsorshipId
      await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
      ids.push(id)
    }
    setClock(Date.UTC(2027, 5, 1, 12))
    await runTerms()
    expect((await Promise.all(ids.map(stateOf))).every(s => s === 'active')).toBe(true)
    setClock(Date.UTC(2027, 5, 2, 12))
    await runTerms()
    setClock(NOV_29)
    expect(await rows("SELECT 1 FROM core_notifications WHERE type_key = 'fundraising.sponsorship-renewal-due' AND subject_id IN (SELECT value FROM json_each(?))", JSON.stringify(ids))).toHaveLength(30)
  })

  it('moves, audits and announces nothing when a term changed after the run read it', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields({ startsOn: '2028-01-01', endsOn: '2028-01-31' }))).body.sponsorshipId
    await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
    const audited = () => rows("SELECT 1 FROM core_audit WHERE record_type = 'fundraising.sponsorship' AND record_id = ? AND action = 'state'", id)
    // Agreeing it is audited; the run must add nothing.
    const before = (await audited()).length
    setClock(Date.UTC(2028, 1, 5, 12))
    const run = inContext(async () => {
      const unit = createUnit()
      await terms(unit.view())
      // Withdrawn by a manager between the run's read and its batch.
      await env.DB.prepare("UPDATE fundraising_sponsorships SET state = 'withdrawn' WHERE id = ?").bind(id).run()
      await unit.commit()
    })
    await expect(run).rejects.toMatchObject({ code: 'fundraising.sponsorship.moved' })
    setClock(NOV_29)
    expect(await stateOf(id)).toBe('withdrawn')
    expect((await audited()).length).toBe(before)
    expect(await rows("SELECT 1 FROM core_events WHERE name = 'fundraising.sponsorship.ended' AND payload LIKE ?", `%${id}%`)).toEqual([])
  })

  it('renews as a new linked row with the same length and benefits, once', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields({ startsOn: '2026-09-01', endsOn: '2027-08-31' }))).body.sponsorshipId
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/renew`, {})).body.code).toBe('fundraising.sponsorship.wrong-state')
    await req('POST', `/api/fundraising/sponsorships/${id}/benefits`, { kindTermId: tickets, detail: 'Opening night', quantity: 4, dueOn: '2026-10-01' })
    await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
    const renewed = await req('POST', `/api/fundraising/sponsorships/${id}/renew`, {})
    expect(renewed.status).toBe(200)
    const next = (await req('GET', `/api/fundraising/sponsorships/${renewed.body.sponsorshipId}`)).body
    expect(next.sponsorship).toMatchObject({ state: 'proposed', renewalOfId: id, startsOn: '2027-09-01', endsOn: '2028-08-31', note: null })
    expect(next.benefits).toMatchObject([{ kind: 'Tickets', quantity: 4, dueOn: null, deliveredAt: null }])
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.sponsorship.renewedById).toBe(renewed.body.sponsorshipId)
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/renew`, {})).body.code).toBe('fundraising.sponsorship.renewed')
  })
})

describe('FR-31: the benefits checklist', () => {
  it('ticks, unticks and removes benefits, and counts the overdue ones', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields({ sponsorName: 'Bean Café' }))).body.sponsorshipId
    const early = (await req('POST', `/api/fundraising/sponsorships/${id}/benefits`, { kindTermId: programme, detail: 'Full page', quantity: 1, dueOn: '2026-11-20' })).body.benefitId
    const later = (await req('POST', `/api/fundraising/sponsorships/${id}/benefits`, { kindTermId: tickets, detail: null, quantity: 2, dueOn: '2027-02-01' })).body.benefitId
    const line = async () => (await req('GET', '/api/fundraising/sponsorships', undefined, committee)).body.sponsorships.find((s: { id: string }) => s.id === id)
    // Proposed: nothing is owed yet.
    expect(await line()).toMatchObject({ benefits: 2, delivered: 0, overdue: 0 })
    await req('PATCH', `/api/fundraising/sponsorships/${id}`, { step: 'agree' })
    expect(await line()).toMatchObject({ overdue: 1 })
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}/benefits/${early}`, { delivered: true })).status).toBe(200)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}/benefits/${early}`, { delivered: true })).body.code).toBe('fundraising.sponsorship.benefit-changed')
    expect(await line()).toMatchObject({ delivered: 1, overdue: 0 })
    expect((await req('DELETE', `/api/fundraising/sponsorships/${id}/benefits/${early}`, {})).body.code).toBe('fundraising.sponsorship.benefit-delivered')
    await req('PATCH', `/api/fundraising/sponsorships/${id}/benefits/${early}`, { delivered: false })
    expect((await req('DELETE', `/api/fundraising/sponsorships/${id}/benefits/${early}`, {})).status).toBe(200)
    expect((await req('PATCH', `/api/fundraising/sponsorships/${id}/benefits/${later}`, { kindTermId: tickets, detail: 'Press night', quantity: 6, dueOn: '2027-02-01' })).status).toBe(200)
    expect((await req('GET', `/api/fundraising/sponsorships/${id}`)).body.benefits).toMatchObject([{ id: later, detail: 'Press night', quantity: 6 }])
    expect((await req('POST', `/api/fundraising/sponsorships/${id}/benefits`, { kindTermId: headline, detail: null, quantity: 1, dueOn: null })).status).toBe(404)
  })
})

describe('Retention', () => {
  it('anonymises a finished sponsorship\'s contact once the retention has passed after its term', async () => {
    const id = (await req('POST', '/api/fundraising/sponsorships', fields({ sponsorName: 'Old Mill', startsOn: '2026-01-01', endsOn: '2026-06-30' }))).body.sponsorshipId
    await env.DB.prepare("UPDATE fundraising_sponsorships SET state = 'ended' WHERE id = ?").bind(id).run()
    await commit(unit => sweep(unit))
    expect((await rows('SELECT contact_email FROM fundraising_sponsorships WHERE id = ?', id))[0]).toEqual({ contact_email: 'pat@acme.example' })
    setClock(Date.UTC(2026, 5, 30, 12) + 2556 * DAY)
    await commit(unit => sweep(unit))
    expect((await rows('SELECT sponsor_name, contact_name, contact_email, note FROM fundraising_sponsorships WHERE id = ?', id))[0]).toEqual({ sponsor_name: 'Old Mill', contact_name: null, contact_email: null, note: null })
    setClock(NOV_29)
  })
})
