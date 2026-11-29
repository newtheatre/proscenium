// Your giving (A1, A2, FR-23, FR-48; rules G8, K3): a signed-in donor's gifts newest first with their
// Gift Aid status, their declarations, cancelling the one in force, and withdrawing a shown amount.
import { all, first, refuse, today, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { endDeclaration } from './declaration-records'
import { giftAidOn } from './gift-aid'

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
  return { gifts, declarations, giftAid: await giftAidOn() || declarations.length > 0, today: await today() }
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
