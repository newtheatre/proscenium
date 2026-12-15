// Charges (rules P1 to P5): what one membership owes, opened in the unit that writes its application,
// voided with it, and paid through Payments with the owner membership-fees.charge.
import { first, newId, nowMs, refuse, type UnitView } from '#kit'
import { cancelIntent, intentStatus, priceSale, pricesWithoutCode, redeemSale } from '#modules/payments'
import type { ChargeQuote, ChargeStatus, MembershipCharge } from '#modules/membership'
import { priceInForce } from './prices'

export interface ChargeRow { id: string, membership_id: string, amount_minor: number, currency: string, state: ChargeStatus['state'], intent_id: string | null, refunded_minor: number, paid_at: number | null }

/** The membership's charge that is not void. */
export function chargeOf(membershipId: string): Promise<ChargeRow | null> {
  return first<ChargeRow>("SELECT id, membership_id, amount_minor, currency, state, intent_id, refunded_minor, paid_at FROM membership_fees_charges WHERE membership_id = ? AND state <> 'void'", membershipId)
}

export const FEE_KIND = 'membership-fees.fee'

type OpenInput = Parameters<MembershipCharge['open']>[1]

/** What a promotion takes off the fee, for the member or the code they typed; nothing when none applies. Reads only. */
async function feeSaving(input: OpenInput, listMinor: number) {
  const code = input.promoCode?.trim()
  if (!code && !await pricesWithoutCode('online')) return null
  const priced = await priceSale({ channel: 'online', buyer: input.accountId ?? null, codes: code ? [code] : [], items: [{ key: 'fee', kind: FEE_KIND, listMinor, quantity: 1, facts: { schemeId: input.schemeId, lengthOptionId: input.lengthOptionId, kind: input.kind } }] })
  const minor = priced.items[0]?.discountMinor ?? 0
  // A fee is never silently free (S5): one with nothing left to pay is waived by staff, with a reason.
  if (minor >= listMinor) refuse('membership-fees.charge.free', 'This offer would leave nothing to pay for the membership.', { status: 409, remedy: 'Ask the theatre, who can waive the fee.' })
  return { minor, priced }
}

export async function openCharge(unit: UnitView, input: OpenInput): Promise<ChargeQuote> {
  const price = await priceInForce(input.schemeId, input.lengthOptionId, input.kind, input.on)
  // S5: never silently free.
  if (!price) refuse('membership-fees.price.none', 'This scheme has no fee set yet, so it cannot be joined online.', { status: 409, remedy: 'Contact the theatre to join.' })
  const at = nowMs()
  const chargeId = newId('mfc')
  const saving = await feeSaving(input, price!.amountMinor)
  // The saving stands while its charge does: a charge voided gives its use back.
  const kept = saving?.minor ? (await redeemSale(unit, saving.priced, { kind: FEE_KIND, saleRef: chargeId, refs: { fee: chargeId } })).fee ?? null : null
  const amountMinor = price!.amountMinor - (saving?.minor ?? 0)
  unit.add({
    sql: "INSERT INTO membership_fees_charges (id, membership_id, price_id, amount_minor, discount_minor, promo_redemption_id, currency, tax_code, state, refunded_minor, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 0, ?, ?)",
    params: [chargeId, input.membershipId, price!.priceId, amountMinor, saving?.minor ?? 0, kept, price!.currency, price!.taxCode, at, at],
  }).expect(1, { code: 'membership-fees.charge.exists', reason: 'This membership has already been charged.' })
  unit.audit({ action: 'create', record: ['membership-fees.charge', chargeId], detail: { membershipId: input.membershipId, kind: input.kind, amountMinor, ...(saving?.minor ? { discountMinor: saving.minor } : {}) } })
  return { priceId: price!.priceId, amountMinor, currency: price!.currency }
}

/** Voids an open charge, cancelling a payment still being taken for it. A paid charge is left alone. */
export async function voidCharge(unit: UnitView, membershipId: string): Promise<void> {
  const charge = await chargeOf(membershipId)
  if (!charge || charge.state !== 'open') return
  const intent = charge.intent_id ? await intentStatus(charge.intent_id) : null
  if (intent?.state === 'open') await cancelIntent(unit, charge.intent_id!)
  unit.add({ sql: "UPDATE membership_fees_charges SET state = 'void', intent_id = NULL, updated_at = ? WHERE id = ? AND state = 'open'", params: [nowMs(), charge.id] })
  unit.audit({ action: 'state', record: ['membership-fees.charge', charge.id], detail: { to: 'void' } })
}
