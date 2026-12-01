// Gift Aid declarations (FR-20, FR-22; rules G1, G6, G7, G9): made on the Give page with a gift, or
// afterwards from the thanks page or the emailed Add Gift Aid link. A declaration is never edited; a
// new enduring one supersedes the one in force, which ends the day the new one is made.
import { z } from 'zod'
import { first, linkTokens, newId, nowMs, Refusal, refuse, siteUrl, today, useSetting, type UnitView } from '#kit'
import { currentPolicyVersion, notify, notifyAddress } from '#modules/core'
import { declarationById, declarationsOf, giftAidOn, onReceipt, pastFourYears, refreshDonor, type Change, type Covering, type Donor, type Reason } from './gift-aid'
import { amountWords } from './words'

export const declarationFields = z.object({
  title: z.string().trim().max(4).optional(), // not-policy: HMRC's schedule limit
  firstName: z.string().trim().min(1).max(35), // not-policy: HMRC's schedule limit
  lastName: z.string().trim().min(1).max(35), // not-policy: HMRC's schedule limit
  house: z.string().trim().min(1).max(40), // not-policy: HMRC's schedule limit
  postcode: z.string().trim().max(10).optional(), // not-policy: a postcode's length
  overseas: z.boolean().optional(),
  address: z.string().trim().max(200).optional(), // not-policy: shape bound
  scope: z.enum(['single', 'enduring']),
  wordingVersion: z.number().int().min(1),
}).strict()
export type DeclarationFields = z.infer<typeof declarationFields>

const POSTCODE = /^([A-Z]{1,2}\d[A-Z\d]?) ?(\d[A-Z]{2})$/

/** The declaration's wording as the donor would be shown it now, or null while Gift Aid is off. */
export async function declarationWording(): Promise<{ version: number, charity: string } | null> {
  if (!await giftAidOn()) return null
  const version = await currentPolicyVersion('gift-aid')
  return version ? { version: version.number, charity: await useSetting('fundraising.gift-aid.charity-name') as string } : null
}

/** A UK postcode in capitals with its one space; a taxpayer living abroad gives none. */
function postcodeOf(fields: DeclarationFields): string | null {
  if (fields.overseas) return null
  const match = POSTCODE.exec((fields.postcode ?? '').toUpperCase().replace(/\s+/g, ' '))
  if (!match) refuse('fundraising.gift-aid.postcode', 'Give a UK postcode, or say you live abroad.', { status: 422, fields: { postcode: 'fundraising.gift-aid.postcode' } }) // not-policy: HTTP status
  return `${match![1]} ${match![2]}`
}

export interface Making {
  donor: Donor
  fields: DeclarationFields
  donationId: string | null
  method: 'online' | 'paper'
  recordedBy?: string | null
  // Staff entering a paper form give the day it was signed, and the id its scan was uploaded under; superseding names the one replaced.
  madeOn?: string
  scan?: { declarationId: string, fileId: string }
  coversFrom?: string
  supersedes?: string
}

/** The wording the donor was shown, still current, and the postcode as HMRC takes it. */
async function checked(making: Making): Promise<{ charity: string, versionId: string, postcode: string | null }> {
  const wording = await declarationWording()
  if (!wording) refuse('fundraising.gift-aid.off', 'Gift Aid is not taken here.', { status: 409 }) // not-policy: HTTP status
  if (wording!.version !== making.fields.wordingVersion) refuse('fundraising.gift-aid.wording-changed', 'The declaration has changed since the page was opened.', { status: 409, remedy: 'Read the declaration again and tick the box.' }) // not-policy: HTTP status
  if (making.fields.scope === 'single' && !making.donationId) refuse('fundraising.gift-aid.no-gift', 'A declaration for one gift needs that gift.', { status: 422 }) // not-policy: HTTP status
  const postcode = postcodeOf(making.fields)
  return { charity: wording!.charity, versionId: (await currentPolicyVersion('gift-aid'))!.id, postcode }
}

/** Refuses a declaration that could not be made now, without making it. */
export async function checkDeclaration(making: Making): Promise<void> {
  await checked(making)
}

/** G7: the enduring declaration a new one ends: the one named, or the donor's in force. */
async function replaced(making: Making): Promise<Covering | undefined> {
  if (making.fields.scope === 'single') return undefined
  if (making.supersedes) return await declarationById(making.supersedes) ?? undefined
  return (await declarationsOf(making.donor)).find(d => d.kind === 'enduring' && d.endsOn === null)
}

/** The new declaration's id and scan: those its scan was uploaded under (FR-24), or a fresh id and none. */
const madeAs = (making: Making): [string, string | null] => making.scan ? [making.scan.declarationId, making.scan.fileId] : [newId('gdc'), null]

/** Adds a declaration to the unit, ending the enduring one it supersedes, and tells the donor. */
export async function declare(unit: UnitView, making: Making): Promise<{ made: Covering, change: Change }> {
  const { donor, fields } = making
  const { charity, versionId, postcode } = await checked(making)
  const madeOn = making.madeOn ?? await today()
  const at = nowMs()
  const [id, scanId] = madeAs(making)
  const single = fields.scope === 'single'
  const by = making.recordedBy ?? null
  const superseded = await replaced(making)
  if (superseded) {
    unit.add({ sql: "INSERT INTO fundraising_declaration_ends (declaration_id, ends_on, reason, recorded_by, created_at) SELECT ?, ?, 'superseded', ?, ? WHERE NOT EXISTS (SELECT 1 FROM fundraising_declaration_ends WHERE declaration_id = ?)", params: [superseded.id, madeOn, by, at, superseded.id] })
      .expect(1, { code: 'fundraising.declaration.ended', reason: 'That declaration has already ended.' })
  }
  const coversFrom = making.coversFrom ?? (single ? madeOn : pastFourYears(madeOn))
  const donationId = single ? making.donationId : null
  unit.add({
    sql: `INSERT INTO fundraising_declarations (id, account_id, contact_email, title, first_name, last_name, house, postcode, address, overseas, kind, donation_id, covers_from, made_on, method, wording_version_id, evidence_file_id, supersedes_id, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, donor.accountId, donor.accountId ? null : donor.email, fields.title || null, fields.firstName, fields.lastName, fields.house, postcode, fields.address || null, fields.overseas ? 1 : 0,
      fields.scope, donationId, coversFrom, madeOn, making.method, versionId, scanId, superseded?.id ?? null, by, at],
  })
  unit.audit({ action: 'create', record: ['fundraising.declaration', id], detail: { kind: fields.scope, method: making.method } })
  await confirm(unit, donor, { id, scope: fields.scope, charity })
  const made: Covering = { id, kind: fields.scope, donationId, coversFrom, madeOn, createdAt: at, endsOn: null }
  return { made, change: { add: [made], end: superseded ? { id: superseded.id, endsOn: madeOn } : undefined } }
}

async function confirm(unit: UnitView, donor: Donor, made: { id: string, scope: 'single' | 'enduring', charity: string }): Promise<void> {
  const type = made.scope === 'single' ? 'fundraising.declaration-confirmed-single' : 'fundraising.declaration-confirmed'
  const record = ['fundraising.declaration', made.id] as const
  const variables = { charity: made.charity }
  if (donor.accountId) await notify(unit, type, { to: donor.accountId, variables, dedupeKey: made.id, subject: record })
  else if (donor.email) await notifyAddress(unit, type, { address: donor.email, variables, dedupeKey: made.id, record })
}

export interface GiftForGiftAid { id: string, account_id: string | null, contact_email: string | null, received_on: string | null, organisation: number, has_benefit: number, gift_aid: string, gift_aid_reason: string | null, amount_minor: number, currency: string }

const GIFT = `SELECT id, account_id, contact_email, received_on, (company_id IS NOT NULL OR organisation_name IS NOT NULL) AS organisation, has_benefit, gift_aid, gift_aid_reason, amount_minor, currency
  FROM fundraising_donations`

/** G6: a received gift that a declaration would make claimable. */
export const canAddGiftAid = (gift: Pick<GiftForGiftAid, 'gift_aid' | 'gift_aid_reason'>) => gift.gift_aid === 'ineligible' && gift.gift_aid_reason === 'no-declaration'

/** The gift a thanks page or an Add Gift Aid link opens, by the hash of its token. */
export const giftByHash = (column: 'link_hash' | 'gift_aid_link_hash', hash: string) => first<GiftForGiftAid>(`${GIFT} WHERE ${column} = ? AND state = 'received'`, hash)

/** Declares for a received gift, settling it and the donor's other open gifts; the emailed link is used up. */
export async function declareForGift(unit: UnitView, gift: GiftForGiftAid, fields: DeclarationFields): Promise<void> {
  if (!canAddGiftAid(gift)) refuse('fundraising.gift-aid.not-needed', 'This gift cannot take Gift Aid now.', { status: 409 }) // not-policy: HTTP status
  const donor = { accountId: gift.account_id, email: gift.contact_email }
  // Claims the gift first, so a second declaration made at the same moment finds it taken.
  unit.add({ sql: "UPDATE fundraising_donations SET gift_aid_link_hash = NULL WHERE id = ? AND gift_aid = 'ineligible' AND gift_aid_reason = 'no-declaration'", params: [gift.id] })
    .expect(1, { code: 'fundraising.gift-aid.not-needed', reason: 'Gift Aid was added to this gift a moment ago.' })
  const { change } = await declare(unit, { donor, fields, donationId: gift.id, method: 'online' })
  await refreshDonor(unit, donor, change)
}

/**
 * Ruling 12: the declaration given with a gift is made once the gift is received, never before. If
 * Gift Aid went off or its wording changed while the donor paid, none is made and the thanks offers the link.
 */
export async function declareOnReceipt(unit: UnitView, gift: { id: string, account_id: string | null, contact_email: string | null, gift_aid_declaring: string | null }): Promise<Change> {
  if (!gift.gift_aid_declaring) return {}
  const donor = { accountId: gift.account_id, email: gift.account_id ? null : gift.contact_email }
  try {
    const { change } = await declare(unit, { donor, fields: declarationFields.parse(JSON.parse(gift.gift_aid_declaring)), donationId: gift.id, method: 'online' })
    await refreshDonor(unit, donor, change)
    return change
  }
  catch (error) {
    if (error instanceof Refusal) return {}
    throw error
  }
}

/**
 * On receipt: the gift's Gift Aid status, and for one a declaration would fix, a new Add Gift Aid
 * link for the thanks email (its token handed straight to the notification, its hash kept).
 */
export async function settleGiftAid(unit: UnitView, gift: GiftForGiftAid, receivedOn: string, change: Change = {}): Promise<{ status: string, reason: Reason | null, link: string | null, covered: boolean }> {
  const donor = { accountId: gift.account_id, email: gift.contact_email }
  const settled = await onReceipt({ id: gift.id, receivedOn, organisation: !!gift.organisation, hasBenefit: !!gift.has_benefit }, donor, change)
  let link: string | null = null
  let hash: string | null = null
  if (settled.reason === 'no-declaration' && (donor.accountId || donor.email)) {
    const issued = await linkTokens.issue()
    link = await siteUrl(`/support/gift-aid/${issued.token}`)
    hash = issued.hash
  }
  unit.add({ sql: 'UPDATE fundraising_donations SET gift_aid = ?, gift_aid_reason = ?, declaration_id = ?, gift_aid_link_hash = ? WHERE id = ?', params: [settled.status, settled.reason, settled.declarationId, hash, gift.id] })
  return { status: settled.status, reason: settled.reason, link, covered: settled.declarationId !== null }
}

/** What Gift Aid adds to a gift, as the thanks email and the Give page say it. */
export async function giftAidWorth(amountMinor: number, currency: string): Promise<string> {
  const rate = await useSetting('fundraising.gift-aid.rate-percent') as number
  return amountWords(Math.floor(amountMinor * rate / 100), currency) // not-policy: a percentage
}
