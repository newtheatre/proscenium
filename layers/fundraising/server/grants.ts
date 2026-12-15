// Grant applications (FR-49, part 3, GR1 to GR7): an application runs from planned to the funder's
// decision; an award owes reports and is closed once nothing more is owed. Never public (GR7).
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, today, useSetting, type UnitView } from '#kit'
import type { GRANT_STATES } from './db/grants'
import { companyOf } from './sponsors'

export const grantFields = z.object({
  title: z.string().trim().min(1).max(120), // not-policy: the column's bound
  funderName: z.string().trim().min(1).max(120), // not-policy: the column's bound
  contactName: z.string().trim().max(120).nullable(), // not-policy: shape bound
  contactEmail: z.email().max(254).nullable(), // not-policy: an address's bound
  fundId: z.string().min(1),
  productionId: z.string().nullable(),
  leadId: z.string().min(1),
  deadlineAt: z.number().int().nullable(),
  funderCompanyId: z.string().nullable().default(null),
}).strict()
export type GrantFields = z.infer<typeof grantFields>

const reason = z.string().trim().min(1).max(500) // not-policy: shape bound
export const grantStep = z.discriminatedUnion('step', [
  z.object({ step: z.literal('draft') }).strict(),
  z.object({ step: z.literal('submit'), askedMinor: z.number().int().min(1), submittedOn: z.iso.date() }).strict(),
  z.object({ step: z.literal('award'), awardedMinor: z.number().int().min(1), decidedOn: z.iso.date(), conditions: z.string().trim().min(1).max(2000) }).strict(), // not-policy: the column's bound
  z.object({ step: z.literal('decline'), decidedOn: z.iso.date() }).strict(),
  z.object({ step: z.literal('withdraw'), reason, funderTold: z.boolean() }).strict(),
  z.object({ step: z.literal('close'), reason: reason.nullable() }).strict(),
])
export type GrantStep = z.infer<typeof grantStep>

type State = (typeof GRANT_STATES)[number]
export interface GrantLine {
  id: string
  title: string
  funderName: string
  fundName: string
  state: State
  deadlineAt: number | null
  askedMinor: number | null
  awardedMinor: number | null
  receivedMinor: number
  currency: string
  leadName: string | null
  reportsDue: number
}
export interface Grant extends GrantLine, Omit<GrantFields, 'title' | 'funderName' | 'deadlineAt'> {
  productionTitle: string | null
  submittedOn: string | null
  decidedOn: string | null
  conditions: string | null
  reason: string | null
  funderTold: boolean
}

const LINE = `g.id, g.title, g.funder_name AS funderName, f.name AS fundName, g.state, g.deadline_at AS deadlineAt, g.asked_minor AS askedMinor,
  g.awarded_minor AS awardedMinor, g.received_minor AS receivedMinor, g.currency, coalesce(a.preferred_name, a.name) AS leadName,
  (SELECT count(*) FROM fundraising_grant_reports r WHERE r.application_id = g.id AND r.state = 'due') AS reportsDue`
const FULL = `${LINE}, g.funder_company_id AS funderCompanyId, g.contact_name AS contactName, g.contact_email AS contactEmail, g.fund_id AS fundId,
  g.production_id AS productionId, p.title AS productionTitle, g.lead_id AS leadId, g.submitted_on AS submittedOn, g.decided_on AS decidedOn,
  g.conditions, g.reason, g.funder_told AS funderTold`
const FROM = `FROM fundraising_grant_applications g JOIN fundraising_funds f ON f.id = g.fund_id
  LEFT JOIN core_accounts a ON a.id = g.lead_id LEFT JOIN core_productions p ON p.id = g.production_id`
const ORDER = "CASE g.state WHEN 'awarded' THEN 0 WHEN 'submitted' THEN 1 WHEN 'drafting' THEN 2 WHEN 'planned' THEN 3 ELSE 4 END, coalesce(g.deadline_at, g.updated_at) DESC" // not-policy: list order

export async function listGrants(): Promise<GrantLine[]> {
  return all<GrantLine>(`SELECT ${LINE} ${FROM} ORDER BY ${ORDER}`)
}

export async function grantsFor(productionId: string): Promise<GrantLine[]> {
  return all<GrantLine>(`SELECT ${LINE} ${FROM} WHERE g.production_id = ? ORDER BY ${ORDER}`, productionId)
}

/** The applications made to a company as funder, for its Grants tab. */
export async function grantsFrom(companyId: string): Promise<GrantLine[]> {
  return all<GrantLine>(`SELECT ${LINE} ${FROM} WHERE g.funder_company_id = ? ORDER BY ${ORDER}`, companyId)
}

export async function requireGrant(id: string): Promise<Grant> {
  const row = await first<Grant>(`SELECT ${FULL} ${FROM} WHERE g.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no grant application with that reference.', { status: 404 })
  return { ...row, funderTold: !!row.funderTold }
}

const field = (name: string, code: string, reason: string, status = 422) => refuse(code, reason, { status, fields: { [name]: code } }) // not-policy: HTTP status

async function checkFields(input: GrantFields): Promise<void> {
  if (!await first("SELECT 1 FROM fundraising_funds WHERE id = ? AND state = 'active'", input.fundId))
    field('fundId', 'core.not-found', 'There is no such fund.', 404) // not-policy: HTTP status
  if (input.productionId && !await first('SELECT 1 FROM core_productions WHERE id = ?', input.productionId))
    field('productionId', 'core.not-found', 'There is no such production.', 404) // not-policy: HTTP status
  if (!await first('SELECT 1 FROM core_accounts WHERE id = ? AND anonymised_at IS NULL', input.leadId))
    field('leadId', 'core.not-found', 'There is no such person.', 404) // not-policy: HTTP status
  if (input.funderCompanyId && !await companyOf(input.funderCompanyId))
    field('funderCompanyId', 'core.not-found', 'There is no such company.', 404) // not-policy: HTTP status
}

const COLUMNS = 'title, funder_name, contact_name, contact_email, fund_id, production_id, lead_id, deadline_at, funder_company_id'
const values = (i: GrantFields) => [i.title, i.funderName, i.contactName || null, i.contactEmail?.trim().toLowerCase() || null, i.fundId, i.productionId, i.leadId, i.deadlineAt, i.funderCompanyId ?? null]
const CHANGED = { code: 'fundraising.grant.changed', reason: 'This application changed while you were looking at it.' }
const FINISHED: State[] = ['declined', 'withdrawn', 'closed']

/** FR-49: staff record an opportunity, which starts planned. */
export async function createGrant(unit: UnitView, input: GrantFields): Promise<string> {
  await checkFields(input)
  const id = newId('gga')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_grant_applications (id, ${COLUMNS}, currency, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?)`,
    params: [id, ...values(input), await useSetting('core.locale.currency') as string, at, at],
  })
  unit.audit({ action: 'create', record: ['fundraising.grant', id] })
  return id
}

/** Details change until it is finished; the fund is fixed once awarded, as payments are credited to it. */
export async function updateGrant(unit: UnitView, g: Grant, input: GrantFields): Promise<void> {
  if (FINISHED.includes(g.state)) refuse('fundraising.grant.finished', 'This application is finished, so it cannot change.', { status: 409 })
  if (g.state === 'awarded' && input.fundId !== g.fundId) field('fundId', 'fundraising.grant.fund-fixed', 'The award is credited to its fund, so the fund cannot change now.', 409) // not-policy: HTTP status
  await checkFields(input)
  unit.add({
    sql: `UPDATE fundraising_grant_applications SET ${COLUMNS.split(', ').map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND state = ?`,
    params: [...values(input), nowMs(), g.id, g.state],
  }).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['fundraising.grant', g.id] })
}

const FROM_STATES: Record<GrantStep['step'], State[]> = {
  draft: ['planned'], submit: ['drafting'], award: ['submitted'], decline: ['submitted'], withdraw: ['planned', 'drafting', 'submitted'], close: ['awarded'],
}
const TO: Record<GrantStep['step'], State> = { draft: 'drafting', submit: 'submitted', award: 'awarded', decline: 'declined', withdraw: 'withdrawn', close: 'closed' }

function checkDates(g: Grant, input: GrantStep, day: string): void {
  const date = 'submittedOn' in input ? input.submittedOn : 'decidedOn' in input ? input.decidedOn : null
  if (date && date > day) field('submittedOn' in input ? 'submittedOn' : 'decidedOn', 'fundraising.grant.date-ahead', 'That day has not come yet.')
  if ('decidedOn' in input && g.submittedOn && input.decidedOn < g.submittedOn) field('decidedOn', 'fundraising.grant.decided-first', 'The funder decided after it was submitted.')
}

async function checkClose(g: Grant, reason: string | null): Promise<void> {
  if (await first("SELECT 1 FROM fundraising_grant_reports WHERE application_id = ? AND state = 'due'", g.id))
    refuse('fundraising.grant.reports-due', 'Send or waive every report the funder is owed first.', { status: 409 })
  if (g.receivedMinor < (g.awardedMinor ?? 0) && !reason)
    field('reason', 'fundraising.grant.short-reason', 'Less was received than awarded, so say why it is closing.')
}

async function guard(g: Grant, input: GrantStep, day: string): Promise<void> {
  checkDates(g, input, day)
  if (input.step === 'withdraw' && g.state === 'submitted' && !input.funderTold)
    field('funderTold', 'fundraising.grant.tell-funder', 'Tell the funder it is withdrawn, then say so here.')
  if (input.step === 'close') await checkClose(g, input.reason)
}

const SETS: Record<GrantStep['step'], (i: never, day: string) => Record<string, unknown>> = {
  draft: () => ({}),
  submit: (i: { askedMinor: number, submittedOn: string }) => ({ asked_minor: i.askedMinor, submitted_on: i.submittedOn }),
  award: (i: { awardedMinor: number, decidedOn: string, conditions: string }) => ({ awarded_minor: i.awardedMinor, decided_on: i.decidedOn, conditions: i.conditions }),
  decline: (i: { decidedOn: string }) => ({ decided_on: i.decidedOn, ended_on: i.decidedOn }),
  withdraw: (i: { reason: string, funderTold: boolean }, day) => ({ reason: i.reason, funder_told: i.funderTold ? 1 : 0, ended_on: day }),
  close: (i: { reason: string | null }, day) => ({ reason: i.reason, ended_on: day }),
}

/** Part 3 by hand: each step from the states it may leave, with its guard. */
export async function moveGrant(unit: UnitView, g: Grant, input: GrantStep): Promise<void> {
  if (!FROM_STATES[input.step].includes(g.state)) refuse('fundraising.grant.wrong-state', 'This application cannot do that now.', { status: 409 })
  const day = await today()
  await guard(g, input, day)
  const sets = SETS[input.step](input as never, day)
  const to = TO[input.step]
  unit.add({
    sql: `UPDATE fundraising_grant_applications SET ${Object.keys(sets).map(c => `${c} = ?, `).join('')}state = ?, updated_at = ? WHERE id = ? AND state = ?`,
    params: [...Object.values(sets), to, nowMs(), g.id, g.state],
  }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['fundraising.grant', g.id], detail: { from: g.state, to } })
  const record = { record: ['fundraising.grant', g.id] as [string, string] }
  if (input.step === 'award') unit.announce('fundraising.grant.awarded', { applicationId: g.id, fundId: g.fundId, productionId: g.productionId, awardedMinor: input.awardedMinor }, record)
  if (input.step === 'close') unit.announce('fundraising.grant.closed', { applicationId: g.id, receivedMinor: g.receivedMinor }, record)
}
