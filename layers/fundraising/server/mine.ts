// Your giving (A1, A2, FR-23, FR-23a, FR-48; rules G8, K3): a signed-in donor's gifts newest first with
// their Gift Aid status, their declarations, making one or cancelling the one in force, and withdrawing a shown amount.
import { all, first, refuse, today, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { endDeclaration } from './declaration-records'
import { declareForGift, type DeclarationFields, type GiftForGiftAid } from './declarations'
import { giftAidOn, pastFourYears } from './gift-aid'
import { giftAidOffer, type GiftAidOffer } from './giving'

const PAGE = 200 // not-policy: one screen of a list

export interface MyGift { id: string, reference: string | null, amountMinor: number, refundedMinor: number, currency: string, fund: string, campaign: string | null, receivedOn: string, state: string, giftAid: string, acknowledgeAs: string | null, showAmount: number }
export interface MyDeclaration { id: string, kind: 'single' | 'enduring', madeOn: string, coversFrom: string, house: string, postcode: string | null, endsOn: string | null, endReason: string | null }

const mine = (alias: string, n: number) => `${alias}.account_id IN (${accountScopeSql(`?${n}`)})`

/** What A1 shows: gifts, declarations, and whether Gift Aid words appear at all. */
export async function myGiving(actor: Actor) {
  if (!actor.accountId) refuse('core.access.denied', 'Sign in to see your giving.', { status: 401 }) // not-policy: HTTP status
  const gifts = await all<MyGift>(
    `SELECT d.id, d.reference, d.amount_minor AS amountMinor, d.refunded_minor AS refundedMinor, d.currency, f.name AS fund, c.title AS campaign, d.received_on AS receivedOn, d.state,
       d.gift_aid AS giftAid, d.acknowledge_as AS acknowledgeAs, coalesce(d.show_amount, 0) AS showAmount
      FROM fundraising_donations d JOIN fundraising_funds f ON f.id = d.fund_id LEFT JOIN fundraising_campaigns c ON c.id = d.campaign_id
      WHERE d.state IN ('received', 'refunded') AND ${mine('d', 1)} ORDER BY d.received_on DESC, d.created_at DESC LIMIT ${PAGE}`, actor.accountId)
  const declarations = await all<MyDeclaration>(
    `SELECT d.id, d.kind, d.made_on AS madeOn, d.covers_from AS coversFrom, d.house, d.postcode, e.ends_on AS endsOn, e.reason AS endReason
      FROM fundraising_declarations d LEFT JOIN fundraising_declaration_ends e ON e.declaration_id = d.id
      WHERE ${mine('d', 1)} ORDER BY d.made_on DESC, d.created_at DESC`, actor.accountId)
  return { gifts, declarations, giftAid: await giftAidOn() || declarations.length > 0, today: await today(), declare: await declarationOffer(actor.accountId!) }
}

// Received gifts of the donor's a declaration made today would cover and make claimable (G6), newest first.
const UNCOVERED = `FROM fundraising_donations d WHERE d.state = 'received' AND d.gift_aid = 'ineligible' AND d.gift_aid_reason = 'no-declaration'
  AND d.received_on >= ?2 AND ${mine('d', 1)}`

// FR-23a: an enduring declaration of the donor's, under any of their merged accounts, not yet ended on ?2.
const IN_FORCE = `SELECT 1 FROM fundraising_declarations x LEFT JOIN fundraising_declaration_ends e ON e.declaration_id = x.id
  WHERE x.kind = 'enduring' AND (e.ends_on IS NULL OR e.ends_on > ?2) AND ${mine('x', 1)}`
const inForce = async (accountId: string) => !!await first(IN_FORCE, accountId, await today())

/** FR-23a: the wording to offer and how many gifts it would cover, or null when there is nothing to declare for. */
async function declarationOffer(accountId: string): Promise<{ offer: GiftAidOffer, gifts: number } | null> {
  const offer = await giftAidOffer()
  if (!offer || await inForce(accountId)) return null
  const row = await first<{ n: number }>(`SELECT count(*) AS n ${UNCOVERED}`, accountId, pastFourYears(await today()))
  return row?.n ? { offer, gifts: row.n } : null
}

/**
 * FR-23a: the donor declares from Your giving without giving again. Ruling 12 ties an online declaration
 * to a received gift, so it is made on their newest gift it would cover, as the Add Gift Aid link makes it.
 */
export async function declareMine(unit: UnitView, actor: Actor, fields: DeclarationFields): Promise<void> {
  if (fields.scope !== 'enduring') refuse('fundraising.gift-aid.enduring-only', 'From Your giving a declaration covers your past and future gifts.', { status: 422, fields: { scope: 'fundraising.gift-aid.enduring-only' } }) // not-policy: HTTP status
  if (actor.accountId && await inForce(actor.accountId)) refuse('fundraising.gift-aid.in-force', 'Your Gift Aid declaration already covers your gifts.', { status: 409 }) // not-policy: HTTP status
  const gift = actor.accountId
    ? await first<GiftForGiftAid>(`SELECT d.id, d.account_id, d.contact_email, d.received_on, (d.company_id IS NOT NULL OR d.organisation_name IS NOT NULL) AS organisation, d.has_benefit, d.gift_aid, d.gift_aid_reason, d.amount_minor, d.currency
        ${UNCOVERED} ORDER BY d.received_on DESC, d.created_at DESC LIMIT 1`, actor.accountId, pastFourYears(await today()))
    : null
  if (!gift) refuse('fundraising.gift-aid.nothing-to-cover', 'You have no gift for Gift Aid to cover.', { status: 409, remedy: 'You can add Gift Aid the next time you give.' }) // not-policy: HTTP status
  await declareForGift(unit, gift!, fields)
}

/** A2: the donor ends their own enduring declaration, tomorrow at the earliest; past gifts stay covered. */
export async function cancelMine(unit: UnitView, actor: Actor, id: string, endsOn?: string): Promise<{ endsOn: string }> {
  const own = await first<{ id: string }>(`SELECT d.id FROM fundraising_declarations d WHERE d.id = ?1 AND d.kind = 'enduring' AND ${mine('d', 2)}`, id, actor.accountId ?? '')
  if (!own) refuse('core.not-found', 'There is no such declaration.', { status: 404 }) // not-policy: HTTP status
  return endDeclaration(unit, actor, id, { reason: 'donor-cancelled', endsOn })
}

/** K3: the donor stops their amount showing beside their name. Only withdrawing is offered here. */
export function hideMyAmount(unit: UnitView, actor: Actor, id: string): { donationId: string } {
  unit.add({ sql: `UPDATE fundraising_donations SET show_amount = 0 WHERE id = ?1 AND show_amount = 1 AND ${mine('fundraising_donations', 2)}`, params: [id, actor.accountId ?? ''] })
    .expect(1, { code: 'core.not-found', reason: 'There is no such gift showing its amount.' })
  unit.audit({ action: 'update', record: ['fundraising.donation', id], detail: { fields: ['show_amount'] } })
  return { donationId: id }
}
