// Gift Aid declarations for staff (C9, C10, FR-24; rules G7, G8): the list, one declaration and the
// gifts it covers, a paper form entered, and ending or superseding one. A declaration is never edited.
import { z } from 'zod'
import { all, can, dayInLanguage, first, nowMs, ownRecordExempt, refuse, today, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { addDays } from '#kit/clock'
import { addressDigest, fileUrl, notify, notifyAddress, verifiedAddressDigests } from '#modules/core'
import { ENDING_REASONS } from './db/schema'
import { declarationFields, declarationWording, declare } from './declarations'
import type { DonationLine } from './donations'
import { refreshDonor, type Change, type Donor } from './gift-aid'
import { attachScan } from './declaration-scans'

const PAGE = 200 // not-policy: one screen of a list, searched for the rest

export interface DeclarationLine { id: string, title: string | null, firstName: string, lastName: string, postcode: string | null, overseas: number, kind: 'single' | 'enduring', madeOn: string, method: string, endsOn: string | null, endReason: string | null }
export interface DeclarationRecord extends DeclarationLine {
  house: string
  address: string | null
  coversFrom: string
  accountId: string | null
  account: string | null
  email: string | null
  version: number
  recordedBy: string | null
  supersedesId: string | null
  supersededById: string | null
  /** The scanned paper form (FR-24), opened at its address once core has checked it. */
  scan: { name: string | null, state: string, url: string | null } | null
  gifts: DonationLine[]
  canManage: boolean
}

const LINE = 'd.id, d.title, d.first_name AS firstName, d.last_name AS lastName, d.postcode, d.overseas, d.kind, d.made_on AS madeOn, d.method, e.ends_on AS endsOn, e.reason AS endReason'
const FROM = 'FROM fundraising_declarations d LEFT JOIN fundraising_declaration_ends e ON e.declaration_id = d.id'

/** C9: newest first, searched by name or postcode. */
export async function listDeclarations(q?: string): Promise<DeclarationLine[]> {
  const like = q ? `%${q.toLowerCase().replace(/\s+/g, '')}%` : null
  return all<DeclarationLine>(
    `SELECT ${LINE} ${FROM}
      WHERE (? IS NULL OR replace(lower(d.first_name || d.last_name), ' ', '') LIKE ? OR replace(lower(coalesce(d.postcode, '')), ' ', '') LIKE ?)
      ORDER BY d.made_on DESC, d.created_at DESC LIMIT ${PAGE}`, like, like, like)
}

/** A person's declarations, merged accounts included, for the Giving tab on their account. */
export async function declarationsOf(accountId: string): Promise<DeclarationLine[]> {
  return all<DeclarationLine>(`SELECT ${LINE} ${FROM} WHERE d.account_id IN (${accountScopeSql('?1')}) ORDER BY d.made_on DESC, d.created_at DESC LIMIT ${PAGE}`, accountId)
}

/** C10: one declaration, its wording version, what it replaced or was replaced by, and the gifts it covers. */
export async function getDeclaration(id: string, canManage: boolean): Promise<DeclarationRecord> {
  const row = await first<Omit<DeclarationRecord, 'gifts' | 'canManage' | 'scan'> & { scanId: string | null }>(
    `SELECT ${LINE}, d.house, d.address, d.covers_from AS coversFrom, d.account_id AS accountId, a.name AS account, d.contact_email AS email, v.number AS version, r.name AS recordedBy,
       d.supersedes_id AS supersedesId, (SELECT n.id FROM fundraising_declarations n WHERE n.supersedes_id = d.id) AS supersededById, d.evidence_file_id AS scanId
      ${FROM} JOIN core_policy_versions v ON v.id = d.wording_version_id LEFT JOIN core_accounts a ON a.id = d.account_id LEFT JOIN core_accounts r ON r.id = d.recorded_by
      WHERE d.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no declaration with that reference.', { status: 404 }) // not-policy: HTTP status
  const gifts = await all<DonationLine>(
    `SELECT g.id, g.reference, coalesce(g.donor_name, g.organisation_name, a.name, g.contact_email) AS donor, g.amount_minor AS amountMinor, g.refunded_minor AS refundedMinor, g.currency,
       f.name AS fund, g.channel, g.state, g.received_on AS receivedOn, g.gift_aid AS giftAid
      FROM fundraising_donations g JOIN fundraising_funds f ON f.id = g.fund_id LEFT JOIN core_accounts a ON a.id = g.account_id
      WHERE g.declaration_id = ? ORDER BY g.received_on DESC LIMIT ${PAGE}`, id)
  const { scanId, ...declaration } = row!
  const file = scanId ? await first<{ name: string | null, state: string }>('SELECT original_name AS name, state FROM core_files WHERE id = ?', scanId) : null
  const scan = file && { ...file, url: file.state === 'ready' ? fileUrl(scanId!) : null }
  return { ...declaration, scan, gifts, canManage }
}

interface Held { id: string, account_id: string | null, contact_email: string | null, kind: 'single' | 'enduring', covers_from: string, ends_on: string | null }
const held = (id: string) => first<Held>(
  'SELECT d.id, d.account_id, d.contact_email, d.kind, d.covers_from, e.ends_on FROM fundraising_declarations d LEFT JOIN fundraising_declaration_ends e ON e.declaration_id = d.id WHERE d.id = ?', id)

export const endFields = z.object({
  reason: z.enum(ENDING_REASONS).exclude(['superseded']),
  endsOn: z.iso.date().optional(),
}).strict()

// Ruling 11: HMRC has been paid on these, so the declaration cannot be undone as if never made.
const CLAIMED_GIFT = "SELECT 1 FROM fundraising_donations WHERE declaration_id = ?1 AND gift_aid IN ('claimed', 'adjusted')"
const CLAIMED = { code: 'fundraising.declaration.claimed', reason: 'Gift Aid has been claimed on gifts this declaration covers, so it cannot be ended as entered in error.' }

/**
 * G8: a declaration stops covering gifts from the day it ends, tomorrow at the earliest, so today's stay
 * covered. One entered in error ends where it began, covering nothing; only that ends a single one.
 */
export async function endDeclaration(unit: UnitView, actor: Actor, id: string, input: z.infer<typeof endFields>): Promise<{ endsOn: string }> {
  const d = await held(id)
  if (!d) refuse('core.not-found', 'There is no declaration with that reference.', { status: 404 }) // not-policy: HTTP status
  const error = input.reason === 'entered-in-error'
  if (d!.kind === 'single' && !error) refuse('fundraising.declaration.single', 'A declaration for one gift cannot be cancelled once the gift is given.', { status: 409, fields: { reason: 'fundraising.declaration.single' } }) // not-policy: HTTP status
  if (error && await first(CLAIMED_GIFT, id))
    refuse(CLAIMED.code, CLAIMED.reason, { status: 409, remedy: 'Tell HMRC, and end it from the day it should stop instead.' }) // not-policy: HTTP status
  const earliest = addDays(await today(), 1)
  const endsOn = error ? d!.covers_from : input.endsOn ?? earliest
  if (endsOn < earliest && !error) refuse('fundraising.declaration.ends-too-soon', 'A declaration stops covering gifts from tomorrow at the earliest.', { status: 422, fields: { endsOn: 'fundraising.declaration.ends-too-soon' } }) // not-policy: HTTP status
  const unclaimed = error ? ` AND NOT EXISTS (${CLAIMED_GIFT})` : ''
  unit.add({ sql: `INSERT INTO fundraising_declaration_ends (declaration_id, ends_on, reason, recorded_by, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (SELECT 1 FROM fundraising_declaration_ends WHERE declaration_id = ?1)${unclaimed}`, params: [id, endsOn, input.reason, actor.accountId, nowMs()] })
    .expect(1, { code: 'fundraising.declaration.ended', reason: 'That declaration has already ended.' })
  unit.audit({ action: 'update', record: ['fundraising.declaration', id], detail: { ended: input.reason } })
  const donor = { accountId: d!.account_id, email: d!.contact_email }
  await refreshDonor(unit, donor, { end: { id, endsOn } })
  await tellEnded(unit, donor, id, endsOn)
  return { endsOn }
}

async function tellEnded(unit: UnitView, donor: Donor, id: string, endsOn: string): Promise<void> {
  const wording = await declarationWording()
  const variables = { charity: wording?.charity ?? '', date: await dayInLanguage(endsOn) }
  const record = ['fundraising.declaration', id] as const
  if (donor.accountId) await notify(unit, 'fundraising.declaration-ended', { to: donor.accountId, variables, dedupeKey: `${id}:ended`, subject: record })
  else if (donor.email) await notifyAddress(unit, 'fundraising.declaration-ended', { address: donor.email, variables, dedupeKey: `${id}:ended`, record })
}

const declarant = declarationFields.omit({ scope: true })

export const paperFields = declarant.extend({
  accountId: z.string().optional(),
  email: z.string().trim().email().max(254).optional(), // not-policy: the longest address the mail standards allow
  madeOn: z.iso.date(),
  scan: z.object({ declarationId: z.string().max(40), fileId: z.string().max(40) }).strict().optional(), // not-policy: ids are short
}).strict()

async function paperDonor(input: z.infer<typeof paperFields>): Promise<Donor> {
  if (!input.accountId && !input.email) {
    refuse('fundraising.declaration.no-donor', 'A form for someone with no account or email address covers no gift on its own.', {
      status: 422, fields: { email: 'fundraising.declaration.no-donor' }, remedy: 'Take it with their gift on Record a gift, or add their email address.', // not-policy: HTTP status
    })
  }
  if (!input.accountId) return { accountId: null, email: input.email!.toLowerCase() }
  const known = await first<{ id: string }>('SELECT id FROM core_accounts WHERE id = ? AND merged_into_id IS NULL AND anonymised_at IS NULL', input.accountId)
  if (!known) refuse('fundraising.record.unknown-account', 'There is no one with that account.', { status: 422, fields: { accountId: 'fundraising.record.unknown-account' } }) // not-policy: HTTP status
  return { accountId: known!.id, email: null }
}

const OWN_KEY = 'fundraising.own-declaration'

// declaration.manage refuses the owner, but a new form has no record yet for the kit to ask about.
async function refuseOwn(actor: Actor, donor: Donor): Promise<void> {
  if (!actor.accountId || await ownRecordExempt(actor)) return
  const byAccount = !!donor.accountId && !!(await first(`SELECT 1 AS one WHERE ?1 IN (${accountScopeSql('?2')})`, donor.accountId, actor.accountId))
  const byAddress = !!donor.email && (await verifiedAddressDigests(actor.accountId, OWN_KEY)).includes(await addressDigest(donor.email, OWN_KEY))
  if (byAccount || byAddress) refuse('core.access.own-record', 'You cannot enter a declaration of your own.', { status: 403, remedy: 'Ask another Gift Aid officer to enter it.' }) // not-policy: HTTP status
}

async function refuseSignedLater(madeOn: string): Promise<void> {
  if (madeOn > await today()) refuse('fundraising.declaration.signed-later', 'A form cannot be signed after today.', { status: 422, fields: { madeOn: 'fundraising.declaration.signed-later' } }) // not-policy: HTTP status
}

export const paperWithGiftFields = declarant.extend({ madeOn: z.iso.date() }).strict()

/** FR-16 with FR-24: a paper form handed in with a recorded gift covers that gift, whoever gave it. */
export async function enterPaperWithGift(unit: UnitView, actor: Actor, gift: { id: string, donor: Donor }, input: z.infer<typeof paperWithGiftFields>): Promise<Change> {
  const { id: donationId, donor } = gift
  if (!(await can(actor, 'fundraising.declaration.manage')).allowed) refuse('core.access.denied', 'Only a Gift Aid officer may enter a declaration.', { status: 403 }) // not-policy: HTTP status
  const { madeOn, ...fields } = input
  await refuseSignedLater(madeOn)
  await refuseOwn(actor, donor)
  return (await declare(unit, { donor, fields: { ...fields, scope: 'single' }, donationId, method: 'paper', recordedBy: actor.accountId, madeOn })).change
}

/** FR-24: a signed paper form, enduring, dated the day it was signed, with its scan if uploaded; it supersedes the one in force. */
export async function enterPaper(unit: UnitView, actor: Actor, input: z.infer<typeof paperFields>): Promise<{ declarationId: string }> {
  await refuseSignedLater(input.madeOn)
  const { accountId: _a, email: _e, madeOn, scan, ...fields } = input
  const donor = await paperDonor(input)
  await refuseOwn(actor, donor)
  if (scan) await attachScan(unit, actor, scan)
  const { made, change } = await declare(unit, { donor, fields: { ...fields, scope: 'enduring' }, donationId: null, method: 'paper', recordedBy: actor.accountId, madeOn, scan })
  await refreshDonor(unit, donor, change)
  return { declarationId: made.id }
}

export const supersedeFields = declarant

/** G7: a new name or address makes a new declaration covering what the old one did; the old ends today. */
export async function supersede(unit: UnitView, actor: Actor, id: string, fields: z.infer<typeof supersedeFields>): Promise<{ declarationId: string }> {
  const d = await held(id)
  if (!d) refuse('core.not-found', 'There is no declaration with that reference.', { status: 404 }) // not-policy: HTTP status
  if (d!.kind !== 'enduring' || d!.ends_on !== null) refuse('fundraising.declaration.not-in-force', 'Only an enduring declaration still in force can be replaced.', { status: 409 }) // not-policy: HTTP status
  const donor = { accountId: d!.account_id, email: d!.contact_email }
  const { made, change } = await declare(unit, { donor, fields: { ...fields, scope: 'enduring' }, donationId: null, method: 'paper', recordedBy: actor.accountId, coversFrom: d!.covers_from, supersedes: id })
  await refreshDonor(unit, donor, change)
  return { declarationId: made.id }
}
