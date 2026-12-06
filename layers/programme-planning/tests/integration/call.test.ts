// The call (PP-08 to PP-11, C1 to C5, E4 to E6): the "Call for proposals" template attached to a
// season; a proposal arriving makes its entry, sending changes back updates it while it is a
// candidate, accepting in review makes the show once, and declining or withdrawing takes it off.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { call as callRoute, deliver, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { OPEN, account, ready as formsReady, req as forms } from '../../../forms/tests/integration/stage'
import call from '../../server/contributions/forms.template/call'
import offeredSlots from '../../server/contributions/forms.source/offered-slot'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import proposalGet from '../../server/api/programme-planning/entries/[entry]/proposal.get'
import { programmer, season, started, venue } from './stage'

const decide = server({ 'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost })
const proposalOf = server({ 'GET /api/programme-planning/entries/:entry/proposal': proposalGet })

const mover = person(['forms.response.move', 'forms.response.decide'], { name: 'Mia Mover' })
const proposer = person([], { name: 'Pat Proposer' })
const teamMate = person([], { name: 'Tia Team' })
const decider = person(['programme-planning.plan.manage', 'programme-planning.entry.decide', 'forms.response.decide'], { name: 'Dee Decider' })
const board = (actor: typeof programmer, planId: string, entryId: string, decision: string, version: number) =>
  callRoute(decide, 'POST', `/api/programme-planning/plans/${planId}/entries/${entryId}/${decision}`, { actor, body: { version }, headers: { 'idempotency-key': newId('req') } })
const versionOf = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
const stageOf = async (responseId: string) => (await rows<{ stage_key: string }>('SELECT stage_key FROM forms_responses WHERE id = ?', responseId))[0]!.stage_key

beforeAll(async () => {
  await formsReady()
  await setModule('forms', true)
  for (const who of [mover, proposer, teamMate, decider]) await account(who)
})

// Started from the template, as a programmer would, so its arrival move is kept (system moves are a marker's to write).
async function published() {
  const made = await forms('POST', '/api/forms/forms', { title: 'Call for proposals', template: call.key })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const formId = made.body.formId as string
  expect((await forms('PATCH', `/api/forms/forms/${formId}`, { retentionDays: 365 })).status).toBe(200)
  const { editRevision } = (await forms('GET', `/api/forms/forms/${formId}`)).body.draft
  const done = await forms('POST', `/api/forms/forms/${formId}/publish`, { editRevision })
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return formId
}
const attach = (seasonId: string, formId: string) => forms('PUT', `/api/forms/slots/programme-planning.call/${seasonId}/${formId}`, { ...OPEN, audience: 'signed_in' }, programmer)
async function attached(seasonId: string) {
  const formId = await published()
  const slug = (await forms('GET', `/api/forms/forms/${formId}`)).body.form.slug as string
  const put = await attach(seasonId, formId)
  expect(put.status, JSON.stringify(put.body)).toBe(200)
  return { formId, slug, placementId: put.body.placementId as string }
}

const answers = { 'title': 'The Long Night', 'pitch': 'A new play in one act.', 'minutes': 75, 'wanted': 3, 'rights': false, 'get-in': 90, 'get-out': 30, 'needs': ['piano', 'blackout'] }
async function proposed(at: { slug: string, placementId: string }, who = proposer, more: Record<string, unknown> = {}) {
  const made = await forms('POST', `/api/forms/open/${at.slug}/responses?place=${at.placementId}`, { responseId: newId('fres'), answers: { ...answers, ...more } }, who)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  await deliver()
  return made.body.responseId as string
}
const move = (formId: string, id: string, key: string, note?: string) => forms('POST', `/api/forms/forms/${formId}/responses/${id}/move`, note ? { move: key, note } : { move: key }, mover)
const runs = (id: string) => rows<{ state: string, action_key: string, detail: string | null }>('SELECT state, action_key, detail FROM forms_action_runs WHERE response_id = ? ORDER BY created_at, id', id)
const entryOf = async (responseId: string) => (await rows<any>(`SELECT id, plan_id, source, title, kind, state, applicant_account_id, minutes, get_in_minutes, get_out_minutes,
  performances_wanted, rights_status, production_id, withdrawn_reason FROM programme_planning_entries WHERE source_ref = ?`, `forms:response:${responseId}`))[0]
const needsOf = (entryId: string) => rows<{ slug: string, level: string }>('SELECT t.slug, n.level FROM programme_planning_entry_needs n JOIN core_terms t ON t.id = n.term_id WHERE n.entry_id = ? ORDER BY t.slug', entryId)

describe('the call', () => {
  it('turns a proposal into an entry on a plan it starts, with the answers bound to its fields', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    expect((await attach(seasonId, await published())).body.code).toBe('forms.slot.full')
    const responseId = await proposed(at)
    expect(await runs(responseId)).toEqual([{ state: 'done', action_key: 'programme-planning.make-entry', detail: null }])
    const entry = await entryOf(responseId)
    expect(entry).toMatchObject({ source: 'call', title: 'The Long Night', kind: 'own', state: 'candidate', applicant_account_id: proposer.accountId, minutes: 75, get_in_minutes: 90, get_out_minutes: 30, performances_wanted: 3, rights_status: 'none-needed' })
    expect(await rows('SELECT season_id FROM programme_planning_plans WHERE id = ?', entry.plan_id)).toEqual([{ season_id: seasonId }])
    expect(await needsOf(entry.id)).toEqual([{ slug: 'blackout', level: 'required' }, { slug: 'piano', level: 'required' }])
  })

  it('keeps the times a proposer can and cannot play, and the collections asked for that the season allows (PP-09)', async () => {
    const { id: seasonId } = await season()
    const collection = async (state: string, ofSeason: string | null) => {
      const id = newId('cln')
      await rows('INSERT INTO core_collections (id, slug, name, colour, season_id, state, sort, created_at) VALUES (?, ?, ?, \'#336699\', ?, ?, 0, 0)', id, id, `Strand ${id}`, ofSeason, state)
      return id
    }
    const [strand, anySeason, elsewhere] = [await collection('published', seasonId), await collection('published', null), await collection('published', (await season()).id)]
    const at = await attached(seasonId)
    const windows = [
      { 'window-kind': 'cannot', 'window-from': '2027-02-03T00:00', 'window-to': '2027-02-05T00:00' },
      { 'window-kind': 'can', 'window-from': '2027-02-01T18:00', 'window-to': '2027-02-01T23:00' },
      { 'window-kind': 'can', 'window-from': '2027-02-09T18:00', 'window-to': '2027-02-09T17:00' },
    ]
    const responseId = await proposed(at, proposer, { windows, collections: [strand, elsewhere, anySeason] })
    const entry = await entryOf(responseId)
    expect(await rows('SELECT kind, starts_at, ends_at FROM programme_planning_entry_windows WHERE entry_id = ? ORDER BY starts_at', entry.id)).toEqual([
      { kind: 'can', starts_at: Date.UTC(2027, 1, 1, 18), ends_at: Date.UTC(2027, 1, 1, 23) },
      { kind: 'cannot', starts_at: Date.UTC(2027, 1, 3), ends_at: Date.UTC(2027, 1, 5) },
    ])
    const kept = JSON.parse((await rows<{ ids: string }>('SELECT collection_ids AS ids FROM programme_planning_entries WHERE id = ?', entry.id))[0]!.ids) as string[]
    expect(kept.sort()).toEqual([strand, anySeason].sort())

    expect((await move(at.formId, responseId, 'return')).status).toBe(200)
    expect((await forms('PUT', `/api/forms/mine/${responseId}`, { answers: { ...answers, windows: [windows[1]] } }, proposer)).status).toBe(200)
    await deliver()
    expect(await rows('SELECT kind FROM programme_planning_entry_windows WHERE entry_id = ?', entry.id)).toEqual([{ kind: 'can' }])
    expect(await rows('SELECT collection_ids AS ids FROM programme_planning_entries WHERE id = ?', entry.id)).toEqual([{ ids: '[]' }])
  })

  it('updates a candidate from changes sent back, and leaves one the programmer has decided', async () => {
    const { id: seasonId, slug } = await season()
    const planId = await started(slug)
    const at = await attached(seasonId)
    const responseId = await proposed(at)
    expect((await move(at.formId, responseId, 'return', 'Say how long the get-in is.')).status).toBe(200)
    const resend = (changes: Record<string, unknown>) => forms('PUT', `/api/forms/mine/${responseId}`, { answers: { ...answers, ...changes } }, proposer)
    expect((await resend({ 'title': 'The Longest Night', 'get-in': 120, 'needs': ['projector'] })).status).toBe(200)
    await deliver()
    const entry = await entryOf(responseId)
    expect(entry).toMatchObject({ plan_id: planId, title: 'The Longest Night', get_in_minutes: 120, state: 'candidate' })
    expect(await needsOf(entry.id)).toEqual([{ slug: 'projector', level: 'required' }])

    const version = (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
    expect((await board(programmer, planId, entry.id, 'withdraw', version)).status).toBe(200)
    expect((await move(at.formId, responseId, 'return')).status).toBe(200)
    expect((await resend({ title: 'Too late' })).status).toBe(200)
    await deliver()
    expect(await entryOf(responseId)).toMatchObject({ title: 'The Longest Night', state: 'withdrawn' })
    expect(await runs(responseId)).toContainEqual({ state: 'skipped', action_key: 'programme-planning.make-entry', detail: 'The entry was not changed: it has been decided, so it is the programmer\'s now.' })
  })

  it('makes the show once when the proposal is accepted in review', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const responseId = await proposed(at)
    expect((await move(at.formId, responseId, 'accept')).status).toBe(200)
    await deliver()
    const entry = await entryOf(responseId)
    expect(entry).toMatchObject({ state: 'accepted' })
    expect(await rows('SELECT title, kind, running_minutes, state FROM core_productions WHERE id = ?', entry.production_id)).toEqual([{ title: 'The Long Night', kind: 'own', running_minutes: 75, state: 'draft' }])
    expect((await runs(responseId)).map(r => `${r.action_key} ${r.state}`).sort()).toEqual(['programme-planning.accept-entry done', 'programme-planning.make-entry done'])
    expect(await rows('SELECT record_type FROM forms_action_runs WHERE response_id = ? AND action_key = ?', responseId, 'programme-planning.accept-entry')).toEqual([{ record_type: 'core.production' }])
  })

  it('takes a proposal off the board when it is declined in review or withdrawn by its proposer', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const declined = await proposed(at)
    expect((await move(at.formId, declined, 'decline')).status).toBe(200)
    await deliver()
    expect(await entryOf(declined)).toMatchObject({ state: 'declined' })

    expect((await forms('PATCH', `/api/forms/forms/${at.formId}`, { allowEdits: true })).status).toBe(200)
    const withdrawn = await proposed(at)
    expect((await move(at.formId, withdrawn, 'return')).status).toBe(200)
    expect((await forms('POST', `/api/forms/mine/${withdrawn}/withdraw`, {}, proposer)).status).toBe(200)
    await deliver()
    expect(await entryOf(withdrawn)).toMatchObject({ state: 'withdrawn', withdrawn_reason: 'applicant' })
  })

  it('does not let anyone accept their own proposal', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const responseId = await proposed(at, mover)
    expect((await move(at.formId, responseId, 'accept')).status).toBe(403)
    await deliver()
    expect(await entryOf(responseId)).toMatchObject({ state: 'candidate', production_id: null })
  })

  it('keeps the slots a proposer chose from the plan\'s own, first choice first', async () => {
    const { id: seasonId, slug } = await season()
    const planId = await started(slug)
    const elsewhere = await started((await season()).slug)
    const { spaceId } = await venue('Call slots hall')
    const slot = async (plan: string, label: string, sort: number) => {
      const id = newId('ppsl')
      await rows(`INSERT INTO programme_planning_offered_slots (id, plan_id, label, space_id, first_day, last_day, pattern, takes, sort, created_at, updated_at)
        VALUES (?, ?, ?, ?, '2027-02-01', '2027-02-06', '[]', 1, ?, 0, 0)`, id, plan, label, spaceId, sort)
      return id
    }
    const [week1, week2, other] = [await slot(planId, 'Week one', 1), await slot(planId, 'Week two', 2), await slot(elsewhere, 'Week one', 1)]
    const found = await inContext(() => offeredSlots.search('Week'))
    expect(found).toEqual(expect.arrayContaining([{ id: week1, label: 'Week one · Call slots hall', detail: expect.any(String) }, { id: other, label: 'Week one · Call slots hall', detail: expect.any(String) }]))
    expect(await inContext(() => offeredSlots.labels([week2, 'ppsl_nothing']))).toEqual({ [week2]: 'Week two · Call slots hall' })

    const at = await attached(seasonId)
    const responseId = await proposed(at, proposer, { slots: [week2, other, week1] })
    const entry = await entryOf(responseId)
    const choices = () => rows<{ offered_slot_id: string, rank: number }>('SELECT offered_slot_id, rank FROM programme_planning_slot_choices WHERE entry_id = ? ORDER BY rank', entry.id)
    expect(await choices()).toEqual([{ offered_slot_id: week2, rank: 1 }, { offered_slot_id: week1, rank: 2 }])

    expect((await move(at.formId, responseId, 'return')).status).toBe(200)
    expect((await forms('PUT', `/api/forms/mine/${responseId}`, { answers: { ...answers, slots: [week1] } }, proposer)).status).toBe(200)
    await deliver()
    expect(await choices()).toEqual([{ offered_slot_id: week1, rank: 1 }])
  })

  it('puts the proposed team with a verified account on the entry, and credits everyone by name when the show is accepted (PP-09, PP-10)', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const address = `lead-${newId('adr').slice(-8).toLowerCase()}@example.org`
    await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, 1, \'self\', 0)', newId('aem'), teamMate.accountId, address)
    const team = [
      { 'team-name': 'Ann Lead', 'team-role': 'Director', 'team-section': 'creative-team', 'team-email': address.toUpperCase() },
      { 'team-name': 'Bo Player', 'team-role': 'Hamlet', 'team-section': 'cast', 'team-email': 'nobody-here@example.org' },
    ]
    const responseId = await proposed(at, proposer, { team })
    const entry = await entryOf(responseId)
    expect(await rows('SELECT account_id, role, told FROM programme_planning_entry_people WHERE entry_id = ?', entry.id)).toEqual([{ account_id: teamMate.accountId, role: 'member', told: 0 }])

    expect((await move(at.formId, responseId, 'accept')).status).toBe(200)
    await deliver()
    const { production_id: productionId } = await entryOf(responseId)
    expect(await rows(`SELECT c.credited_name, c.role, t.slug AS section, c.account_id FROM core_production_credits c JOIN core_terms t ON t.id = c.section_term_id
      WHERE c.production_id = ? ORDER BY c.credited_name`, productionId)).toEqual([
      { credited_name: 'Ann Lead', role: 'Director', section: 'creative-team', account_id: null },
      { credited_name: 'Bo Player', role: 'Hamlet', section: 'cast', account_id: null },
    ])
  })

  it('moves the proposal\'s response when the board accepts or declines it, as its review would', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const taken = await proposed(at)
    const entry = await entryOf(taken)
    const refused = await board(programmer, entry.plan_id, entry.id, 'accept', await versionOf(entry.plan_id))
    expect((await refused.json() as any).code).toBe('forms.decision.not-allowed')
    expect(await entryOf(taken)).toMatchObject({ state: 'candidate', production_id: null })

    expect((await board(decider, entry.plan_id, entry.id, 'accept', await versionOf(entry.plan_id))).status).toBe(200)
    expect(await stageOf(taken)).toBe('accepted')
    await deliver()
    const accepted = await entryOf(taken)
    expect(accepted).toMatchObject({ state: 'accepted' })
    expect(await rows('SELECT state, record_id FROM forms_action_runs WHERE response_id = ? AND action_key = ?', taken, 'programme-planning.accept-entry')).toEqual([{ state: 'done', record_id: accepted.production_id }])

    const turned = await proposed(at)
    const other = await entryOf(turned)
    expect((await move(at.formId, turned, 'return')).status).toBe(200)
    const early = await board(decider, other.plan_id, other.id, 'decline', await versionOf(other.plan_id))
    expect((await early.json() as any).code).toBe('forms.decision.not-open')
    expect((await forms('PUT', `/api/forms/mine/${turned}`, { answers }, proposer)).status).toBe(200)
    await deliver()
    expect((await board(decider, other.plan_id, other.id, 'decline', await versionOf(other.plan_id))).status).toBe(200)
    expect(await stageOf(turned)).toBe('declined')
    await deliver()
    expect(await entryOf(turned)).toMatchObject({ state: 'declined' })
  })

  it('reads an entry\'s proposal back, as sent, only to somebody who may read the call\'s responses (screen 6)', async () => {
    const { id: seasonId } = await season()
    const at = await attached(seasonId)
    const entry = await entryOf(await proposed(at))
    const read = async (actor: typeof programmer) => {
      const r = await callRoute(proposalOf, 'GET', `/api/programme-planning/entries/${entry.id}/proposal`, { actor })
      return { status: r.status, body: await r.json() as any }
    }
    const shown = await read(person(['programme-planning.entry.view', 'forms.response.read'], { name: 'Rae Reader' }))
    expect(shown.status, JSON.stringify(shown.body)).toBe(200)
    expect(shown.body.proposal.definition).toBeTruthy()
    expect(JSON.stringify(shown.body.proposal.answers)).toContain('The Long Night')
    expect((await read(person(['programme-planning.entry.view'], { name: 'Nell Viewer' }))).body).toEqual({ proposal: null })
  })
})
