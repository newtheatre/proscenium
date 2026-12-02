// Whether each gift can be claimed (FR-21; rules G1 to G6): a received gift from a person, with no
// benefit, covered by a declaration and still in time is eligible; the first rule it fails is its
// reason. Worked out on receipt and whenever the donor declares, for that donor's open gifts only.
import { all, first, today, useSetting, type UnitView } from '#kit'
import { financeYearOf } from '#modules/finance'
import type { GIFT_AID_REASONS } from './db/schema'

export type Reason = typeof GIFT_AID_REASONS[number]
export interface Covering { id: string, kind: 'single' | 'enduring', donationId: string | null, coversFrom: string, madeOn: string, createdAt: number, endsOn: string | null }
export interface GiftFacts { id: string, receivedOn: string, organisation: boolean, hasBenefit: boolean }
export interface Donor { accountId: string | null, email: string | null }

const DEADLINE_YEARS = 4 // not-policy: HMRC's four years after the accounting period (G5)
const TAX_YEAR_STARTS = '04-06' // not-policy: the UK tax year begins on 6 April

/** Gift Aid is offered only while it is switched on and the theatre's money is pounds (G11). */
export async function giftAidOn(): Promise<boolean> {
  return await useSetting('fundraising.gift-aid.enabled') === true && await useSetting('core.locale.currency') === 'GBP'
}

/** G1: the declaration that covers a gift, the newest where two do. One ended where it began covers nothing. */
export function coverOf(gift: { id: string, receivedOn: string }, declarations: Covering[]): Covering | null {
  const covering = declarations.filter(d => (d.endsOn === null || d.coversFrom < d.endsOn) && (d.kind === 'single'
    ? d.donationId === gift.id
    : d.coversFrom <= gift.receivedOn && (d.endsOn === null || gift.receivedOn < d.endsOn)))
  return covering.sort((a, b) => b.madeOn.localeCompare(a.madeOn) || b.createdAt - a.createdAt)[0] ?? null
}

/** G5: four years after the end of the accounting period the gift was received in. */
export async function claimDeadline(receivedOn: string): Promise<string> {
  const { endsOn } = await financeYearOf(receivedOn)
  return `${Number(endsOn.slice(0, 4)) + DEADLINE_YEARS}${endsOn.slice(4)}`
}

/** The status and reason a received gift settles at; the first rule it fails is the reason. */
export async function statusOf(gift: GiftFacts, declarations: Covering[]): Promise<{ status: 'eligible' | 'ineligible', reason: Reason | null }> {
  const fail = (reason: Reason) => ({ status: 'ineligible' as const, reason })
  if (gift.organisation) return fail('organisation')
  if (gift.hasBenefit) return fail('benefit')
  if (await today() > await claimDeadline(gift.receivedOn)) return fail('too-late')
  // Last, so this reason always means a declaration would make the gift eligible (G6).
  if (!coverOf(gift, declarations)) return fail('no-declaration')
  return { status: 'eligible', reason: null }
}

/** Enduring declarations made now may reach back to 6 April four tax years before (G1). */
export function pastFourYears(madeOn: string): string {
  const year = Number(madeOn.slice(0, 4)) // not-policy: the year of an ISO date
  const taxYear = madeOn.slice(5) >= TAX_YEAR_STARTS ? year : year - 1 // not-policy: the month and day of an ISO date
  return `${taxYear - DEADLINE_YEARS}-${TAX_YEAR_STARTS}`
}

// A donor is their account, or for a guest the address they gave.
const donorWhere = (alias: string) => `(CASE WHEN ? IS NOT NULL THEN ${alias}.account_id = ? ELSE ${alias}.account_id IS NULL AND ${alias}.contact_email = ? END)`
const donorParams = (d: Donor) => [d.accountId, d.accountId, d.email]

const COVERING = `SELECT d.id, d.kind, d.donation_id AS donationId, d.covers_from AS coversFrom, d.made_on AS madeOn, d.created_at AS createdAt, e.ends_on AS endsOn
  FROM fundraising_declarations d LEFT JOIN fundraising_declaration_ends e ON e.declaration_id = d.id`

/** A donor's declarations with their endings. */
export async function declarationsOf(donor: Donor): Promise<Covering[]> {
  if (!donor.accountId && !donor.email) return []
  return all<Covering>(`${COVERING} WHERE ${donorWhere('d')}`, ...donorParams(donor))
}

export const declarationById = (id: string) => first<Covering>(`${COVERING} WHERE d.id = ?`, id)

/** What a gift being received settles at: none while Gift Aid is off. */
export async function onReceipt(gift: GiftFacts, donor: Donor, change: Change = {}): Promise<{ status: 'none' | 'eligible' | 'ineligible', reason: Reason | null, declarationId: string | null }> {
  if (!await giftAidOn()) return { status: 'none', reason: null, declarationId: null }
  const declarations = withChange(await declarationsOf(donor), change)
  return { ...await statusOf(gift, declarations), declarationId: coverOf(gift, declarations)?.id ?? null }
}

export interface Change { add?: Covering[], end?: { id: string, endsOn: string } }

/** The donor's declarations as they stand once this unit's change commits. */
const withChange = (declarations: Covering[], change: Change): Covering[] => [...declarations, ...change.add ?? []]
  .map(d => d.id === change.end?.id ? { ...d, endsOn: change.end.endsOn } : d)

/**
 * Settles the donor's received gifts that are not yet claimed, given their declarations and the change
 * this unit makes to them. Only gifts whose status changes are written, in one statement, each predicated on the old one.
 */
export async function refreshDonor(unit: UnitView, donor: Donor, change: Change = {}): Promise<void> {
  if (!await giftAidOn() || (!donor.accountId && !donor.email)) return
  const declarations = withChange(await declarationsOf(donor), change)
  const gifts = await all<GiftFacts & { giftAid: string, reason: string | null, declarationId: string | null }>(
    `SELECT g.id, g.received_on AS receivedOn, (g.company_id IS NOT NULL OR g.organisation_name IS NOT NULL) AS organisation, g.has_benefit AS hasBenefit,
       g.gift_aid AS giftAid, g.gift_aid_reason AS reason, g.declaration_id AS declarationId
      FROM fundraising_donations g WHERE g.state = 'received' AND g.gift_aid IN ('none', 'eligible', 'ineligible') AND g.sds_status <> 'claimed' AND ${donorWhere('g')}`, ...donorParams(donor))
  const changed: [string, string, string | null, string | null, string][] = []
  for (const gift of gifts) {
    const next = await statusOf({ ...gift, organisation: !!gift.organisation, hasBenefit: !!gift.hasBenefit }, declarations)
    const cover = coverOf(gift, declarations)?.id ?? null
    if (next.status !== gift.giftAid || next.reason !== gift.reason || cover !== gift.declarationId) changed.push([gift.id, next.status, next.reason, cover, gift.giftAid])
  }
  if (!changed.length) return
  unit.add({
    // SD2: never both; a gift that Gift Aid now covers leaves the scheme. Each row is predicated on the status read.
    sql: `UPDATE fundraising_donations AS g SET gift_aid = c.status, gift_aid_reason = c.reason, declaration_id = c.cover,
        sds_status = CASE WHEN c.cover IS NOT NULL AND g.sds_status = 'eligible' THEN 'none' ELSE g.sds_status END
      FROM (SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS status, json_extract(value, '$[2]') AS reason,
              json_extract(value, '$[3]') AS cover, json_extract(value, '$[4]') AS was FROM json_each(?)) AS c
      WHERE g.id = c.id AND g.gift_aid = c.was AND g.sds_status <> 'claimed'`,
    params: [JSON.stringify(changed)],
  })
}
