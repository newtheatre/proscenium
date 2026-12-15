// The Add Gift Aid link (P5, FR-22, rule G6): a single-use token in the thanks email of a gift a
// declaration would cover. It opens only that gift, shows only what was given, and is used up once
// the declaration is made.
import { first, linkTokens, refuse, type UnitView } from '#kit'
import { canAddGiftAid, declareForGift, giftByHash, type DeclarationFields } from './declarations'
import { giftAidOffer, type GiftAidOffer } from './giving'

export interface LinkedGift { amountMinor: number, currency: string, fund: string, receivedOn: string, offer: GiftAidOffer }

async function linkedGift(token: string) {
  const gift = await giftByHash('gift_aid_link_hash', await linkTokens.hash(token))
  const offer = await giftAidOffer()
  if (!gift || !offer || !canAddGiftAid(gift)) refuse('fundraising.gift-aid.link-used', 'This link has been used, or the gift no longer needs it.', { status: 404 }) // not-policy: HTTP status
  return { gift: gift!, offer: offer! }
}

export async function giftAidLink(token: string): Promise<LinkedGift> {
  const { gift, offer } = await linkedGift(token)
  const fund = await first<{ name: string }>('SELECT f.name FROM fundraising_donations d JOIN fundraising_funds f ON f.id = d.fund_id WHERE d.id = ?', gift.id)
  return { amountMinor: gift.amount_minor, currency: gift.currency, fund: fund?.name ?? '', receivedOn: gift.received_on!, offer }
}

export async function addGiftAidByLink(unit: UnitView, token: string, fields: DeclarationFields): Promise<void> {
  const { gift } = await linkedGift(token)
  await declareForGift(unit, gift, fields)
}
