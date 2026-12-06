// The call's test bench: a call form made from a template, attached to a season, proposals sent to it,
// moved in review and decided on the board, with the people who do each.
import { expect } from 'vitest'
import { newId } from '#kit'
import { call as callRoute, deliver, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { OPEN, account, ready as formsReady, req as forms } from '../../../forms/tests/integration/stage'
import call from '../../server/contributions/forms.template/call'
import decisionPost from '../../server/api/programme-planning/plans/[id]/entries/[entry]/[decision].post'
import { programmer } from './stage'

const decide = server({ 'POST /api/programme-planning/plans/:id/entries/:entry/:decision': decisionPost })

export const mover = person(['forms.response.move', 'forms.response.decide'], { name: 'Mia Mover' })
export const proposer = person([], { name: 'Pat Proposer' })
export const teamMate = person([], { name: 'Tia Team' })
export const decider = person(['programme-planning.plan.manage', 'programme-planning.entry.decide', 'forms.response.decide'], { name: 'Dee Decider' })
export const board = (actor: typeof programmer, planId: string, entryId: string, decision: string, version: number) =>
  callRoute(decide, 'POST', `/api/programme-planning/plans/${planId}/entries/${entryId}/${decision}`, { actor, body: { version }, headers: { 'idempotency-key': newId('req') } })
export const versionOf = async (planId: string) => (await rows<{ version: number }>('SELECT version FROM programme_planning_plans WHERE id = ?', planId))[0]!.version
export const stageOf = async (responseId: string) => (await rows<{ stage_key: string }>('SELECT stage_key FROM forms_responses WHERE id = ?', responseId))[0]!.stage_key

export async function readyCalls() {
  await formsReady()
  await setModule('forms', true)
  for (const who of [mover, proposer, teamMate, decider]) await account(who)
}

// Started from the template, as a programmer would, so its arrival move is kept (system moves are a marker's to write).
export async function published(template = call.key) {
  const made = await forms('POST', '/api/forms/forms', { title: 'Call for proposals', template })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  const formId = made.body.formId as string
  expect((await forms('PATCH', `/api/forms/forms/${formId}`, { retentionDays: 365 })).status).toBe(200)
  const { editRevision } = (await forms('GET', `/api/forms/forms/${formId}`)).body.draft
  const done = await forms('POST', `/api/forms/forms/${formId}/publish`, { editRevision })
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return formId
}
export const attach = (seasonId: string, formId: string, terms: Partial<typeof OPEN> = {}) =>
  forms('PUT', `/api/forms/slots/programme-planning.call/${seasonId}/${formId}`, { ...OPEN, audience: 'signed_in', ...terms }, programmer)
export async function attached(seasonId: string, options: { template?: string, terms?: Partial<typeof OPEN> } = {}) {
  const formId = await published(options.template)
  const slug = (await forms('GET', `/api/forms/forms/${formId}`)).body.form.slug as string
  const put = await attach(seasonId, formId, options.terms)
  expect(put.status, JSON.stringify(put.body)).toBe(200)
  return { formId, slug, placementId: put.body.placementId as string }
}

export const answers = { 'title': 'The Long Night', 'pitch': 'A new play in one act.', 'minutes': 75, 'wanted': 3, 'rights': false, 'get-in': 90, 'get-out': 30, 'needs': ['piano', 'blackout'] }
export async function proposed(at: { slug: string, placementId: string }, who = proposer, more: Record<string, unknown> = {}) {
  const made = await forms('POST', `/api/forms/open/${at.slug}/responses?place=${at.placementId}`, { responseId: newId('fres'), answers: { ...answers, ...more } }, who)
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  await deliver()
  return made.body.responseId as string
}
export const move = (formId: string, id: string, key: string, note?: string) => forms('POST', `/api/forms/forms/${formId}/responses/${id}/move`, note ? { move: key, note } : { move: key }, mover)
export const runs = (id: string) => rows<{ state: string, action_key: string, detail: string | null }>('SELECT state, action_key, detail FROM forms_action_runs WHERE response_id = ? ORDER BY created_at, id', id)
export const entryOf = async (responseId: string) => (await rows<any>(`SELECT id, plan_id, source, title, kind, state, applicant_account_id, minutes, get_in_minutes, get_out_minutes,
  performances_wanted, rights_status, production_id, withdrawn_reason, company_id FROM programme_planning_entries WHERE source_ref = ?`, `forms:response:${responseId}`))[0]
