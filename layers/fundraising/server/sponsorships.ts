// Sponsorships (FR-30, part 3): a sponsor's support for a term, from approach to end. The terms are
// fixed once agreed; a renewal is a new row pointing back, so each year keeps what was agreed.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, today, useSetting, type UnitView } from '#kit'
import { COVERS, type SPONSORSHIP_STATES } from './db/schema'
import { nextTerm } from './sponsorship-dates'
import { companyOf } from './sponsors'
import type { SponsorshipStep } from './sponsorship-step'

export const SPONSOR_LEVELS = 'fundraising.sponsor-level'

export const sponsorshipFields = z.object({
  sponsorName: z.string().trim().min(1).max(120), // not-policy: the column's bound
  contactName: z.string().trim().max(120).nullable(), // not-policy: shape bound
  contactEmail: z.email().max(254).nullable(), // not-policy: an address's bound
  levelTermId: z.string().nullable(),
  covers: z.enum(COVERS),
  seasonId: z.string().nullable(),
  productionId: z.string().nullable(),
  amountMinor: z.number().int().min(0),
  inKind: z.string().trim().max(200).nullable(), // not-policy: shape bound
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  acknowledge: z.boolean(),
  link: z.url({ protocol: /^https$/ }).max(500).nullable(), // not-policy: shape bound
  lookedAfterBy: z.string().nullable(),
  note: z.string().trim().max(2000).nullable(), // not-policy: shape bound
  companyId: z.string().nullable().default(null),
}).strict()
export type SponsorshipFields = z.infer<typeof sponsorshipFields>

type State = (typeof SPONSORSHIP_STATES)[number]
export interface SponsorshipLine {
  id: string
  sponsorName: string
  level: string | null
  covers: (typeof COVERS)[number]
  coversName: string | null
  amountMinor: number
  inKind: string | null
  currency: string
  startsOn: string
  endsOn: string
  state: State
  benefits: number
  delivered: number
  overdue: number
}
export interface Sponsorship extends SponsorshipLine, Omit<SponsorshipFields, 'sponsorName' | 'covers' | 'amountMinor' | 'inKind' | 'startsOn' | 'endsOn'> {
  renewalOfId: string | null
  companyName: string | null
  logoFileId: string | null
  renewedById: string | null
  invoiceId: string | null
  receivedMinor: number
  lookedAfterName: string | null
  withdrawReason: string | null
}

// S1: a benefit is overdue once its day has passed undelivered, while the sponsorship stands.
export const OVERDUE = "b.delivered_at IS NULL AND b.due_on IS NOT NULL AND b.due_on < ?1 AND s.state IN ('agreed', 'active', 'ended')"
const LINE = `s.id, s.sponsor_name AS sponsorName, lv.label AS level, s.covers,
  CASE s.covers WHEN 'season' THEN se.name WHEN 'production' THEN p.title END AS coversName,
  s.amount_minor AS amountMinor, s.in_kind AS inKind, s.currency, s.starts_on AS startsOn, s.ends_on AS endsOn, s.state,
  (SELECT count(*) FROM fundraising_sponsorship_benefits b WHERE b.sponsorship_id = s.id) AS benefits,
  (SELECT count(*) FROM fundraising_sponsorship_benefits b WHERE b.sponsorship_id = s.id AND b.delivered_at IS NOT NULL) AS delivered,
  (SELECT count(*) FROM fundraising_sponsorship_benefits b WHERE b.sponsorship_id = s.id AND ${OVERDUE}) AS overdue`
const FULL = `${LINE}, s.contact_name AS contactName, s.contact_email AS contactEmail, s.level_term_id AS levelTermId,
  s.season_id AS seasonId, s.production_id AS productionId, s.acknowledge, s.link, s.looked_after_by AS lookedAfterBy, s.note,
  s.renewal_of_id AS renewalOfId, s.company_id AS companyId, s.logo_file_id AS logoFileId, s.invoice_id AS invoiceId, s.received_minor AS receivedMinor, coalesce(a.preferred_name, a.name) AS lookedAfterName, s.withdraw_reason AS withdrawReason,
  (SELECT r.id FROM fundraising_sponsorships r WHERE r.renewal_of_id = s.id AND r.state <> 'withdrawn') AS renewedById`
const FROM = `FROM fundraising_sponsorships s LEFT JOIN core_terms lv ON lv.id = s.level_term_id
  LEFT JOIN core_seasons se ON se.id = s.season_id LEFT JOIN core_productions p ON p.id = s.production_id`
const ORDER = "CASE s.state WHEN 'active' THEN 0 WHEN 'agreed' THEN 1 WHEN 'proposed' THEN 2 WHEN 'ended' THEN 3 ELSE 4 END, s.ends_on DESC" // not-policy: list order

/** C11, or T2 for one company's sponsorships. */
export async function listSponsorships(companyId?: string): Promise<SponsorshipLine[]> {
  const where = companyId === undefined ? '' : 'WHERE s.company_id = ?2'
  return all<SponsorshipLine>(`SELECT ${LINE} ${FROM} ${where} ORDER BY ${ORDER}`, await today(), ...(companyId === undefined ? [] : [companyId]))
}

export async function getSponsorship(id: string): Promise<Sponsorship | null> {
  const row = await first<Sponsorship>(`SELECT ${FULL} ${FROM} LEFT JOIN core_accounts a ON a.id = s.looked_after_by WHERE s.id = ?2`, await today(), id)
  return row ? { ...row, acknowledge: !!row.acknowledge, companyName: row.companyId ? (await companyOf(row.companyId))?.title ?? null : null } : null
}

export async function requireSponsorship(id: string): Promise<Sponsorship> {
  return await getSponsorship(id) ?? refuse('core.not-found', 'There is no sponsorship with that reference.', { status: 404 })
}

const field = (name: string, code: string, reason: string, status = 422) => refuse(code, reason, { status, fields: { [name]: code } }) // not-policy: HTTP status

async function checkFields(input: SponsorshipFields): Promise<void> {
  if (input.endsOn <= input.startsOn) field('endsOn', 'fundraising.sponsorship.ends-first', 'A sponsorship ends after it starts.')
  if (input.covers === 'season' && !await first('SELECT 1 FROM core_seasons WHERE id = ?', input.seasonId ?? ''))
    field('seasonId', 'fundraising.sponsorship.season-needed', 'Choose the season it covers.')
  if (input.covers === 'production' && !await first('SELECT 1 FROM core_productions WHERE id = ?', input.productionId ?? ''))
    field('productionId', 'fundraising.sponsorship.production-needed', 'Choose the production it covers.')
  if (input.levelTermId && !await first('SELECT 1 FROM core_terms WHERE id = ? AND vocabulary_key = ?', input.levelTermId, SPONSOR_LEVELS))
    field('levelTermId', 'core.not-found', 'There is no such level.', 404) // not-policy: HTTP status
  if (input.lookedAfterBy && !await first('SELECT 1 FROM core_accounts WHERE id = ? AND anonymised_at IS NULL', input.lookedAfterBy))
    field('lookedAfterBy', 'core.not-found', 'There is no such person.', 404) // not-policy: HTTP status
  if (input.companyId && !await companyOf(input.companyId))
    field('companyId', 'core.not-found', 'There is no such company.', 404) // not-policy: HTTP status
}

const COLUMNS = 'sponsor_name, contact_name, contact_email, level_term_id, covers, season_id, production_id, amount_minor, in_kind, starts_on, ends_on, acknowledge, link, looked_after_by, note, company_id'
const values = (i: SponsorshipFields) => [
  i.sponsorName, i.contactName || null, i.contactEmail?.trim().toLowerCase() || null, i.levelTermId, i.covers,
  i.covers === 'season' ? i.seasonId : null, i.covers === 'production' ? i.productionId : null,
  i.amountMinor, i.inKind || null, i.startsOn, i.endsOn, i.acknowledge ? 1 : 0, i.link, i.lookedAfterBy, i.note || null, i.companyId ?? null,
]
const SETS = COLUMNS.split(', ').map(c => `${c} = ?`).join(', ')
const CHANGED = { code: 'fundraising.sponsorship.changed', reason: 'This sponsorship changed while you were editing it.' }

/** FR-30: staff record an approach, which starts proposed. */
export async function createSponsorship(unit: UnitView, input: SponsorshipFields, renewalOf: string | null = null): Promise<string> {
  await checkFields(input)
  const id = newId('gsp')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_sponsorships (id, ${COLUMNS}, currency, state, renewal_of_id, created_at, updated_at)
      SELECT ?, ${COLUMNS.split(', ').map(() => '?').join(', ')}, ?, 'proposed', ?, ?, ?
      WHERE ? IS NULL OR NOT EXISTS (SELECT 1 FROM fundraising_sponsorships WHERE renewal_of_id = ? AND state <> 'withdrawn')`,
    params: [id, ...values(input), await useSetting('core.locale.currency') as string, renewalOf, at, at, renewalOf, renewalOf],
  }).expect(1, { code: 'fundraising.sponsorship.renewed', reason: 'This sponsorship has already been renewed.' })
  unit.audit({ action: 'create', record: ['fundraising.sponsorship', id], detail: renewalOf ? { renewalOf } : undefined })
  return id
}

const TERMS = ['covers', 'seasonId', 'productionId', 'amountMinor', 'inKind', 'startsOn', 'endsOn', 'levelTermId'] as const

/** Contacts and acknowledgement change at any time; the terms only while proposed. */
export async function updateSponsorship(unit: UnitView, s: Sponsorship, input: SponsorshipFields): Promise<void> {
  if (s.state === 'withdrawn' || s.state === 'lapsed') refuse('fundraising.sponsorship.closed', 'This sponsorship has finished, so it cannot change.', { status: 409 })
  const now = { ...input, seasonId: input.covers === 'season' ? input.seasonId : null, productionId: input.covers === 'production' ? input.productionId : null, inKind: input.inKind || null }
  if (s.state !== 'proposed' && TERMS.some(k => (now[k] ?? null) !== (s[k] ?? null)))
    refuse('fundraising.sponsorship.terms-fixed', 'These terms were agreed, so they cannot change. Renew it for a new term.', { status: 409 })
  await checkFields(input)
  unit.add({ sql: `UPDATE fundraising_sponsorships SET ${SETS}, updated_at = ? WHERE id = ? AND state = ?`, params: [...values(input), nowMs(), s.id, s.state] }).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id] })
}

/** Part 3 by hand: agreeing needs money or support in kind; one with an invoice is credited first. */
export function moveSponsorship(unit: UnitView, s: Sponsorship, input: SponsorshipStep): void {
  const { step } = input
  const from: State[] = step === 'agree' ? ['proposed'] : ['proposed', 'agreed']
  if (!from.includes(s.state)) refuse('fundraising.sponsorship.wrong-state', 'This sponsorship cannot do that now.', { status: 409 })
  if (step === 'agree' && !s.amountMinor && !s.inKind) refuse('fundraising.sponsorship.nothing-agreed', 'Set an amount or what is given in kind before agreeing.', { status: 422 })
  if (step === 'withdraw' && s.invoiceId) refuse('fundraising.sponsorship.invoiced', 'Credit its invoice before withdrawing it.', { status: 409 })
  const to = step === 'agree' ? 'agreed' : 'withdrawn'
  const reason = input.step === 'withdraw' ? input.reason : null
  unit.add({ sql: 'UPDATE fundraising_sponsorships SET state = ?, withdraw_reason = ?, updated_at = ? WHERE id = ? AND state = ?', params: [to, reason, nowMs(), s.id, s.state] }).expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['fundraising.sponsorship', s.id], detail: { from: s.state, to } })
  if (step === 'agree') unit.announce('fundraising.sponsorship.agreed', { sponsorshipId: s.id, companyId: s.companyId ?? null }, { record: ['fundraising.sponsorship', s.id] })
}

/** A new term for a sponsor: proposed, starting the day after this one ends and as long, with its benefits to deliver again. */
export async function renewSponsorship(unit: UnitView, s: Sponsorship): Promise<string> {
  if (!['agreed', 'active', 'ended', 'lapsed'].includes(s.state)) refuse('fundraising.sponsorship.wrong-state', 'Only an agreed sponsorship can be renewed.', { status: 409 })
  if (s.renewedById) refuse('fundraising.sponsorship.renewed', 'This sponsorship has already been renewed.', { status: 409 })
  const id = await createSponsorship(unit, {
    sponsorName: s.sponsorName, contactName: s.contactName, contactEmail: s.contactEmail, levelTermId: s.levelTermId, covers: s.covers,
    seasonId: s.seasonId, productionId: s.productionId, amountMinor: s.amountMinor, inKind: s.inKind, ...nextTerm(s.startsOn, s.endsOn),
    acknowledge: s.acknowledge, link: s.link, lookedAfterBy: s.lookedAfterBy, note: null, companyId: s.companyId,
  }, s.id)
  const at = nowMs()
  for (const b of await all<{ kind: string, detail: string | null, quantity: number }>('SELECT kind_term_id AS kind, detail, quantity FROM fundraising_sponsorship_benefits WHERE sponsorship_id = ? ORDER BY created_at', s.id)) {
    unit.add({ sql: 'INSERT INTO fundraising_sponsorship_benefits (id, sponsorship_id, kind_term_id, detail, quantity, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', params: [newId('gsb'), id, b.kind, b.detail, b.quantity, at, at] })
  }
  return id
}
